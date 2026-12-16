-- ============================================================
-- MIGRACIÓN: Encuesta de usabilidad CSUQ v3 (TEMPORAL)
-- Ejecutar DESPUÉS de rls_hardening.sql. Idempotente.
-- Ejecutar en: Supabase Dashboard → SQL Editor → New query
--
-- Cuestionario CSUQ (Computer System Usability Questionnaire, Lewis)
-- de 16 ítems, escala 1–7 (1 = Totalmente de acuerdo, 7 = Totalmente en
-- desacuerdo) y «No aplica» guardado como NULL.
--
--   survey_settings → fila única (id = 1): encuesta abierta/cerrada y si
--                     se exige que el estudiante tenga registros de uso.
--   csuq_responses  → una respuesta por estudiante registrado.
--
-- Seguridad:
--   anon          → SIN acceso a las tablas. Solo las RPC csuq_status()
--                   y csuq_submit(), que validan todo en el servidor.
--   authenticated → lee y borra respuestas; lee y modifica la
--                   configuración (abrir/cerrar la encuesta).
--
-- Al final del archivo está el bloque comentado para ELIMINAR la
-- encuesta por completo cuando termine el estudio.
-- ============================================================

-- ---------- Configuración (fila única) ----------

create table if not exists survey_settings (
  id int primary key default 1 check (id = 1),
  csuq_open boolean not null default false,
  require_usage boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into survey_settings (id) values (1) on conflict (id) do nothing;

create or replace function public.survey_settings_touch()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists survey_settings_touch on survey_settings;
create trigger survey_settings_touch
  before update on survey_settings
  for each row execute function public.survey_settings_touch();

-- ---------- Respuestas ----------

create table if not exists csuq_responses (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references students(id) on delete cascade,
  laboratory_id uuid references laboratories(id) on delete set null,
  -- 16 respuestas en orden; NULL = «No aplica»
  answers smallint[] not null,
  comment text,
  -- registros de uso REALES del estudiante al momento de responder
  usage_count int not null,
  created_at timestamptz not null default now(),
  constraint csuq_answers_length check (array_ndims(answers) = 1 and cardinality(answers) = 16),
  constraint csuq_answers_range check (array_remove(answers, null) <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  constraint csuq_comment_length check (comment is null or char_length(comment) <= 1000),
  constraint csuq_usage_count_check check (usage_count >= 0)
);

create index if not exists idx_csuq_responses_created_at on csuq_responses (created_at desc);

-- ---------- RLS y privilegios ----------

alter table survey_settings enable row level security;
alter table csuq_responses enable row level security;

drop policy if exists "autenticados leen configuracion encuesta" on survey_settings;
create policy "autenticados leen configuracion encuesta" on survey_settings
  for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "autenticados editan configuracion encuesta" on survey_settings;
create policy "autenticados editan configuracion encuesta" on survey_settings
  for update to authenticated
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "autenticados leen respuestas csuq" on csuq_responses;
create policy "autenticados leen respuestas csuq" on csuq_responses
  for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "autenticados borran respuestas csuq" on csuq_responses;
create policy "autenticados borran respuestas csuq" on csuq_responses
  for delete to authenticated using (auth.role() = 'authenticated');

revoke all on survey_settings, csuq_responses from public, anon, authenticated;
grant select, update on survey_settings to authenticated;
grant select, delete on csuq_responses to authenticated;

-- ---------- RPC públicas ----------

-- ¿Está abierta la encuesta? (la página pública /encuesta)
create or replace function public.csuq_status()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select csuq_open from survey_settings where id = 1), false)
$$;

-- Guarda la respuesta de un estudiante registrado. Nunca lanza errores de
-- negocio: devuelve 'closed' | 'invalid' | 'not_registered' | 'no_usage'
-- | 'already_answered' | 'ok'. Nunca devuelve el nombre del estudiante.
create or replace function public.csuq_submit(
  p_student_code text,
  p_answers smallint[],
  p_laboratory_id uuid default null,
  p_comment text default null
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings survey_settings;
  v_code text := btrim(coalesce(p_student_code, ''));
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
  v_student_id uuid;
  v_usage int;
begin
  select * into v_settings from survey_settings where id = 1;
  if not found or not v_settings.csuq_open then
    return 'closed';
  end if;

  -- Validación (las mismas reglas que el dominio de la aplicación)
  if v_code !~ '^[0-9]{4,6}$' then
    return 'invalid';
  end if;
  if p_answers is null
     or array_ndims(p_answers) is distinct from 1
     or cardinality(p_answers) <> 16
     or not (array_remove(p_answers, null) <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]) then
    return 'invalid';
  end if;
  if v_comment is not null and char_length(v_comment) > 1000 then
    return 'invalid';
  end if;
  if p_laboratory_id is not null
     and not exists (select 1 from laboratories where id = p_laboratory_id) then
    return 'invalid';
  end if;

  select id into v_student_id from students where student_code = v_code;
  if not found then
    return 'not_registered';
  end if;

  if exists (select 1 from csuq_responses where student_id = v_student_id) then
    return 'already_answered';
  end if;

  -- Uso REAL: excluye filas simuladas sin depender de que exista la
  -- columna «simulated» (to_jsonb devuelve NULL si no existe).
  select count(*) into v_usage
  from usage_records u
  where u.student_id = v_student_id
    and coalesce((to_jsonb(u) ->> 'simulated')::boolean, false) = false;

  if v_settings.require_usage and v_usage = 0 then
    return 'no_usage';
  end if;

  begin
    insert into csuq_responses (student_id, laboratory_id, answers, comment, usage_count)
    values (v_student_id, p_laboratory_id, p_answers, v_comment, v_usage);
  exception when unique_violation then
    return 'already_answered';
  end;

  return 'ok';
end $$;

revoke execute on function public.survey_settings_touch() from public, anon, authenticated;
revoke execute on function public.csuq_status() from public;
revoke execute on function public.csuq_submit(text, smallint[], uuid, text) from public;
grant execute on function public.csuq_status() to anon, authenticated;
grant execute on function public.csuq_submit(text, smallint[], uuid, text) to anon, authenticated;

-- ============================================================
-- Para eliminar la encuesta por completo cuando termine el estudio:
-- (exporte antes los resultados desde /admin/encuesta-csuq)
--
-- drop function if exists public.csuq_submit(text, smallint[], uuid, text);
-- drop function if exists public.csuq_status();
-- drop table if exists csuq_responses;
-- drop table if exists survey_settings;
-- drop function if exists public.survey_settings_touch();
-- ============================================================
