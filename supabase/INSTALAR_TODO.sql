-- ================================================================
-- REGISTRO DE LABORATORIOS · INSTALACIÓN COMPLETA (todo en uno)
-- ESPOCH · Facultad de Mecánica
--
-- Pega TODO este archivo en: Supabase → SQL Editor → New query → Run.
-- Crea todas las tablas, seguridad (RLS endurecido), tiempo real, el
-- módulo de código QR dinámico, el cierre automático de sesiones y los
-- datos iniciales. Se puede ejecutar en una base vacía, sobre una
-- instalación anterior o volver a ejecutar sin romper nada (idempotente).
--
-- Equivale a ejecutar en orden: schema.sql, migrations/class_notes.sql,
-- migrations/auto_checkout.sql, migrations/subjects_level_parallel.sql,
-- migrations/qr_dynamic.sql, migrations/rls_hardening.sql,
-- migrations/csuq_survey.sql (encuesta CSUQ temporal) y
-- seeds/catalogo_computo.sql.
--
-- Los bloques «>>> archivo / <<< fin» son copia LITERAL de esos archivos:
-- no los edites aquí; edita el archivo y ejecuta `npm run sql:sync`.
-- ================================================================

-- ---------- Períodos académicos ----------
create table if not exists academic_periods (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false,
  constraint period_dates check (end_date > start_date)
);

create unique index if not exists uniq_active_period
  on academic_periods (is_active) where is_active;

-- ---------- Catálogos ----------
create table if not exists careers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table if not exists teachers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text unique
);

create table if not exists laboratories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  location text,
  capacity int not null default 40 check (capacity > 0),
  is_active boolean not null default true
);

-- schedule: jsonb [{"day":1,"startTime":"10:00","endTime":"13:00"}, ...]
create table if not exists subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  career_id uuid references careers(id) on delete set null,
  laboratory_id uuid references laboratories(id) on delete set null,
  teacher_id uuid references teachers(id) on delete set null,
  schedule jsonb not null default '[]'::jsonb,
  level int check (level >= 1),                 -- PAO (nivel/semestre)
  parallel text,                                -- paralelo, p. ej. '1'
  enrolled int check (enrolled >= 0)            -- estudiantes matriculados
);

-- ---------- Estudiantes ----------
create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  student_code text not null unique check (student_code ~ '^[0-9]{4,6}$'),
  first_name text not null,
  last_name text not null,
  career_id uuid references careers(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_students_code on students (student_code);

-- ---------- Registros de uso ----------
create table if not exists usage_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  laboratory_id uuid not null references laboratories(id) on delete restrict,
  subject_id uuid references subjects(id) on delete set null,
  teacher_id uuid references teachers(id) on delete set null,
  period_id uuid references academic_periods(id) on delete set null,
  check_in_at timestamptz not null default now(),
  check_out_at timestamptz,
  constraint check_out_after_in check (check_out_at is null or check_out_at >= check_in_at)
);

create index if not exists idx_usage_records_active
  on usage_records (student_id) where check_out_at is null;
create index if not exists idx_usage_records_lab_active
  on usage_records (laboratory_id) where check_out_at is null;
create index if not exists idx_usage_records_check_in on usage_records (check_in_at desc);
create index if not exists idx_usage_records_subject on usage_records (subject_id);
create index if not exists idx_usage_records_period on usage_records (period_id);

create unique index if not exists uniq_active_session_per_student_lab
  on usage_records (student_id, laboratory_id) where check_out_at is null;

-- ---------- Notas de clase del calendario ----------
create table if not exists class_notes (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id) on delete cascade,
  date date not null,
  type text not null check (type in ('cancelled', 'note')),
  note text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists uniq_cancelled_per_subject_date
  on class_notes (subject_id, date) where type = 'cancelled';

create index if not exists idx_class_notes_date on class_notes (date);
-- ---------- Row Level Security ----------
alter table academic_periods enable row level security;
alter table careers enable row level security;
alter table subjects enable row level security;
alter table teachers enable row level security;
alter table laboratories enable row level security;
alter table students enable row level security;
alter table usage_records enable row level security;
alter table class_notes enable row level security;

-- (Las políticas de acceso se definen más abajo, en «Seguridad».)

-- ---------- Realtime ----------
do $$ begin
  alter publication supabase_realtime add table usage_records;
exception when duplicate_object then null; end $$;

-- >>> archivo: migrations/subjects_level_parallel.sql
-- ============================================================
-- MIGRACIÓN: PAO, paralelo y matriculados de cada asignatura
-- Ejecutar DESPUÉS de schema.sql y ANTES de qr_dynamic.sql. Idempotente.
--
-- Varias asignaturas comparten nombre (p. ej. «Fundamentos de
-- Programación» en varios PAO y paralelos): la interfaz las identifica
-- como «Nombre · PAO n · Pm». Los tres campos son opcionales (null = no
-- se conoce).
-- ============================================================

alter table subjects add column if not exists level int;        -- PAO (nivel/semestre)
alter table subjects add column if not exists parallel text;    -- paralelo, p. ej. '1'
alter table subjects add column if not exists enrolled int;     -- estudiantes matriculados

do $$ begin
  alter table subjects add constraint subjects_enrolled_check check (enrolled >= 0);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table subjects add constraint subjects_level_check check (level >= 1);
exception when duplicate_object then null; end $$;
-- <<< fin: migrations/subjects_level_parallel.sql

-- >>> archivo: migrations/qr_dynamic.sql
-- ============================================================
-- MIGRACIÓN: Código QR dinámico (anti-suplantación)
-- Ejecutar DESPUÉS de schema.sql, auto_checkout.sql y subjects_level_parallel.sql.
-- Ejecutar en: Supabase Dashboard → SQL Editor → New query
-- Idempotente: se puede ejecutar varias veces.
--
-- Token: v1.<session_uuid>.<step>.<sig>
--   step = floor(epoch_seconds / rotation_seconds)
--   sig  = primeros 16 hex de HMAC-SHA256(secret, session_uuid || '.' || step)
-- El secreto (32 bytes por sesión) solo existe en esta base de datos.
-- ============================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- Registros de uso: método de ingreso y origen de la salida ----------

alter table usage_records add column if not exists checkin_method text not null default 'manual';
alter table usage_records add column if not exists qr_session_id uuid;
alter table usage_records add column if not exists checkout_source text;

do $$ begin
  alter table usage_records add constraint usage_records_checkin_method_check
    check (checkin_method in ('manual', 'qr', 'assisted'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table usage_records add constraint usage_records_checkout_source_check
    check (checkout_source is null or checkout_source in ('manual', 'auto', 'admin'));
exception when duplicate_object then null; end $$;

-- ---------- Sesiones QR ----------

create table if not exists qr_sessions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id) on delete cascade,
  laboratory_id uuid not null references laboratories(id) on delete restrict,
  secret bytea not null default extensions.gen_random_bytes(32),
  rotation_seconds int not null default 30 check (rotation_seconds between 10 and 120),
  opened_at timestamptz not null default now(),
  -- fin de la franja de clase: después de esta hora ningún token vale
  closes_at timestamptz not null,
  closed_at timestamptz,
  -- auth.uid() de quien la abrió (técnico/docente)
  opened_by uuid,
  constraint qr_sessions_secret_length check (octet_length(secret) = 32),
  constraint qr_sessions_closes_after_open check (closes_at > opened_at)
);

-- Una sola sesión abierta por asignatura
create unique index if not exists uniq_open_qr_session_per_subject
  on qr_sessions (subject_id) where closed_at is null;
create index if not exists idx_qr_sessions_opened_at on qr_sessions (opened_at desc);

do $$ begin
  alter table usage_records add constraint usage_records_qr_session_fk
    foreign key (qr_session_id) references qr_sessions(id) on delete set null;
exception when duplicate_object then null; end $$;

-- Un solo registro por estudiante y sesión QR (anti-replay a nivel de BD)
create unique index if not exists uniq_usage_per_qr_session_student
  on usage_records (qr_session_id, student_id) where qr_session_id is not null;

-- ---------- Intentos de escaneo (indicadores de la tesis) ----------

create table if not exists scan_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references qr_sessions(id) on delete set null,
  student_id uuid references students(id) on delete set null,
  result text not null check (result in
    ('valid', 'expired', 'invalid', 'duplicate', 'session_closed', 'rule_rejected')),
  -- motivo técnico (BAD_SIGNATURE, LAB_FULL, STUDENT_NOT_REGISTERED, …)
  detail text,
  token_step bigint,
  token_age_seconds int,
  created_at timestamptz not null default now()
);

create index if not exists idx_scan_attempts_created_at on scan_attempts (created_at desc);
create index if not exists idx_scan_attempts_session on scan_attempts (session_id);

-- ============================================================
-- Funciones internas (sin EXECUTE para anon/authenticated)
-- ============================================================

-- Firma del token (misma operación que src/domain/qrToken.ts)
create or replace function public.qr_sign(p_secret bytea, p_session_id uuid, p_step bigint)
returns text
language sql
immutable
strict
set search_path = public, extensions, pg_temp
as $$
  select substr(
    encode(
      extensions.hmac(convert_to(p_session_id::text || '.' || p_step::text, 'UTF8'), p_secret, 'sha256'),
      'hex'),
    1, 16)
$$;

-- Fin de la franja de clase EN CURSO (15 min de tolerancia antes del inicio),
-- en hora de Ecuador; null si no hay clase en este momento.
-- schedule: [{"day":1,"startTime":"09:00","endTime":"12:00"}]  (day: 0=dom … 6=sáb)
create or replace function public.qr_class_slot_end(p_schedule jsonb, p_now timestamptz)
returns timestamptz
language sql
stable
set search_path = public, pg_temp
as $$
  select max(((p_now at time zone 'America/Guayaquil')::date + (s.slot ->> 'endTime')::time)
             at time zone 'America/Guayaquil')
  from jsonb_array_elements(coalesce(p_schedule, '[]'::jsonb)) as s(slot)
  where (s.slot ->> 'day')::int = extract(dow from (p_now at time zone 'America/Guayaquil'))::int
    and ((p_now + interval '15 minutes') at time zone 'America/Guayaquil')::time
          >= (s.slot ->> 'startTime')::time
    and (p_now at time zone 'America/Guayaquil')::time < (s.slot ->> 'endTime')::time
$$;

create or replace function public.qr_class_cancelled(p_subject_id uuid, p_now timestamptz)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from class_notes
    where subject_id = p_subject_id
      and type = 'cancelled'
      and date = (p_now at time zone 'America/Guayaquil')::date
  )
$$;

-- Vista pública de una sesión (NUNCA incluye el secreto)
create or replace function public.qr_session_json(p_session_id uuid)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', id, 'subject_id', subject_id, 'laboratory_id', laboratory_id,
    'rotation_seconds', rotation_seconds, 'opened_at', opened_at,
    'closes_at', closes_at, 'closed_at', closed_at, 'opened_by', opened_by)
  from qr_sessions where id = p_session_id
$$;

create or replace function public.qr_open_session_at(
  p_subject_id uuid,
  p_rotation_seconds int,
  p_now timestamptz,
  p_user uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_subject subjects;
  v_lab laboratories;
  v_end timestamptz;
  v_id uuid;
begin
  if p_rotation_seconds is null or p_rotation_seconds not between 10 and 120 then
    raise exception using message = 'INVALID_ROTATION_SECONDS', errcode = 'P0001';
  end if;

  select * into v_subject from subjects where id = p_subject_id;
  if not found then
    raise exception using message = 'SUBJECT_NOT_FOUND', errcode = 'P0001';
  end if;
  if v_subject.laboratory_id is null then
    raise exception using message = 'SUBJECT_WITHOUT_LAB', errcode = 'P0001';
  end if;
  if not exists (select 1 from academic_periods where is_active) then
    raise exception using message = 'NO_ACTIVE_PERIOD', errcode = 'P0001';
  end if;

  v_end := qr_class_slot_end(v_subject.schedule, p_now);
  if v_end is null then
    raise exception using message = 'OUTSIDE_CLASS_HOURS', errcode = 'P0001';
  end if;
  if qr_class_cancelled(p_subject_id, p_now) then
    raise exception using message = 'CLASS_CANCELLED', errcode = 'P0001';
  end if;

  select * into v_lab from laboratories where id = v_subject.laboratory_id;
  if not found or not v_lab.is_active then
    raise exception using message = 'LAB_INACTIVE', errcode = 'P0001';
  end if;

  -- Sesiones vencidas que nadie cerró: se cierran a la hora de fin de su franja
  update qr_sessions set closed_at = closes_at
  where subject_id = p_subject_id and closed_at is null and closes_at <= p_now;

  begin
    insert into qr_sessions (subject_id, laboratory_id, rotation_seconds, opened_at, closes_at, opened_by)
    values (p_subject_id, v_subject.laboratory_id, p_rotation_seconds, p_now, v_end, p_user)
    returning id into v_id;
  exception when unique_violation then
    raise exception using message = 'QR_SESSION_ALREADY_OPEN', errcode = 'P0001';
  end;

  return qr_session_json(v_id);
end;
$$;

create or replace function public.qr_current_token_at(p_session_id uuid, p_now timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  s qr_sessions;
  v_step bigint;
  v_registered int;
begin
  select * into s from qr_sessions where id = p_session_id;
  if not found then
    raise exception using message = 'QR_SESSION_NOT_FOUND', errcode = 'P0001';
  end if;

  select count(*) into v_registered from usage_records where qr_session_id = s.id;

  if s.closed_at is not null or p_now >= s.closes_at then
    return jsonb_build_object('session_id', s.id, 'closed', true, 'registered', v_registered,
                              'server_now', p_now, 'closes_at', s.closes_at);
  end if;

  v_step := floor(extract(epoch from p_now) / s.rotation_seconds)::bigint;
  return jsonb_build_object(
    'session_id', s.id,
    'closed', false,
    'token', 'v1.' || s.id::text || '.' || v_step::text || '.' || qr_sign(s.secret, s.id, v_step),
    'step', v_step,
    'rotation_seconds', s.rotation_seconds,
    'valid_from', to_timestamp(v_step * s.rotation_seconds),
    'valid_until', to_timestamp((v_step + 1) * s.rotation_seconds),
    'server_now', p_now,
    'closes_at', s.closes_at,
    'registered', v_registered);
end;
$$;

-- Registra el intento y construye la respuesta (solo para resultados no válidos)
create or replace function public.qr_log_attempt(
  p_session_id uuid,
  p_student_id uuid,
  p_result text,
  p_detail text,
  p_step bigint,
  p_age int,
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into scan_attempts (session_id, student_id, result, detail, token_step, token_age_seconds, created_at)
  values (p_session_id, p_student_id, p_result, p_detail, p_step, p_age, p_now);

  return jsonb_build_object(
    'ok', p_result = 'valid',
    'code', p_result,
    -- el motivo solo se expone para rechazos por regla de negocio
    'reason', case when p_result = 'rule_rejected' then p_detail end,
    'token_age_seconds', p_age);
end;
$$;

-- Núcleo del registro con QR. NUNCA lanza excepciones por resultados de
-- negocio: siempre devuelve {ok, code, ...} y siempre deja el intento en
-- scan_attempts. Recibe p_now para poder probarse con el tiempo controlado.
create or replace function public.qr_check_in_at(
  p_token text,
  p_student_code text,
  p_first_name text,
  p_last_name text,
  p_career_id uuid,
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  m text[];
  v_session qr_sessions;
  v_step bigint;
  v_current bigint;
  v_age int;
  v_code text;
  v_first text := nullif(btrim(coalesce(p_first_name, '')), '');
  v_last text := nullif(btrim(coalesce(p_last_name, '')), '');
  v_student students;
  v_student_id uuid;
  v_created boolean := false;
  v_lab laboratories;
  v_subject subjects;
  v_period_id uuid;
  v_active int;
  v_record usage_records;
  v_result text;
  v_detail text;
begin
  -- 1. Formato del token
  m := regexp_match(coalesce(p_token, ''),
    '^v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(0|[1-9][0-9]{0,11})\.([0-9a-f]{16})$');
  if m is null then
    return qr_log_attempt(null, null, 'invalid', 'MALFORMED_TOKEN', null, null, p_now);
  end if;
  v_step := m[2]::bigint;

  -- 2. Sesión y firma
  select * into v_session from qr_sessions where id = m[1]::uuid;
  if not found then
    return qr_log_attempt(null, null, 'invalid', 'UNKNOWN_SESSION', v_step, null, p_now);
  end if;
  if qr_sign(v_session.secret, v_session.id, v_step) <> m[3] then
    return qr_log_attempt(v_session.id, null, 'invalid', 'BAD_SIGNATURE', v_step, null, p_now);
  end if;

  v_age := floor(extract(epoch from p_now) - v_step * v_session.rotation_seconds)::int;

  -- 3. Sesión abierta y dentro de su franja
  if v_session.closed_at is not null or p_now >= v_session.closes_at then
    return qr_log_attempt(v_session.id, null, 'session_closed', null, v_step, v_age, p_now);
  end if;

  -- 4. Ventana de tiempo: paso actual o el anterior (gracia)
  v_current := floor(extract(epoch from p_now) / v_session.rotation_seconds)::bigint;
  if v_step > v_current then
    return qr_log_attempt(v_session.id, null, 'invalid', 'FUTURE_STEP', v_step, v_age, p_now);
  end if;
  if v_step < v_current - 1 then
    return qr_log_attempt(v_session.id, null, 'expired', null, v_step, v_age, p_now);
  end if;

  -- 5. Código de estudiante
  v_code := btrim(coalesce(p_student_code, ''));
  if v_code !~ '^[0-9]{4,6}$' then
    return qr_log_attempt(v_session.id, null, 'rule_rejected', 'INVALID_STUDENT_CODE', v_step, v_age, p_now);
  end if;

  -- 6. Reglas de negocio + inserción, en un bloque con SAVEPOINT implícito:
  --    si algo falla, también se deshace la ficha del estudiante creada aquí.
  begin
    -- Bloquea la fila del laboratorio: serializa los ingresos concurrentes
    -- al mismo laboratorio y evita la carrera «leer cupo → insertar».
    select * into v_lab from laboratories where id = v_session.laboratory_id for update;
    if not found then
      raise exception using message = 'LAB_NOT_FOUND', errcode = 'QR001';
    end if;

    select * into v_student from students where student_code = v_code;
    if not found then
      if v_first is null or v_last is null then
        raise exception using message = 'STUDENT_NOT_REGISTERED', errcode = 'QR001';
      end if;
      insert into students (student_code, first_name, last_name, career_id)
      values (v_code, v_first, v_last, p_career_id)
      returning * into v_student;
      v_created := true;
    end if;
    v_student_id := v_student.id;

    select id into v_period_id from academic_periods where is_active;
    if not found then
      raise exception using message = 'NO_ACTIVE_PERIOD', errcode = 'QR001';
    end if;

    select * into v_subject from subjects where id = v_session.subject_id;
    if not found then
      raise exception using message = 'SUBJECT_NOT_FOUND', errcode = 'QR001';
    end if;
    if qr_class_cancelled(v_subject.id, p_now) then
      raise exception using message = 'CLASS_CANCELLED', errcode = 'QR001';
    end if;
    if not v_lab.is_active then
      raise exception using message = 'LAB_INACTIVE', errcode = 'QR001';
    end if;

    if exists (select 1 from usage_records
               where qr_session_id = v_session.id and student_id = v_student.id) then
      raise exception using message = 'ALREADY_REGISTERED_IN_SESSION', errcode = 'QR002';
    end if;
    if exists (select 1 from usage_records
               where student_id = v_student.id and laboratory_id = v_lab.id and check_out_at is null) then
      raise exception using message = 'ALREADY_IN_LAB', errcode = 'QR002';
    end if;

    select count(*) into v_active from usage_records
    where laboratory_id = v_lab.id and check_out_at is null;
    if v_active >= v_lab.capacity then
      raise exception using message = 'LAB_FULL', errcode = 'QR001';
    end if;

    insert into usage_records (student_id, laboratory_id, subject_id, teacher_id, period_id,
                               check_in_at, checkin_method, qr_session_id)
    values (v_student.id, v_lab.id, v_subject.id, v_subject.teacher_id, v_period_id,
            p_now, 'qr', v_session.id)
    returning * into v_record;
  exception
    when sqlstate 'QR001' then
      v_result := 'rule_rejected'; v_detail := sqlerrm;
    when sqlstate 'QR002' then
      v_result := 'duplicate'; v_detail := sqlerrm;
    when unique_violation then
      -- carrera: otro envío simultáneo del mismo estudiante ganó
      v_result := 'duplicate'; v_detail := 'UNIQUE_VIOLATION';
    when foreign_key_violation then
      v_result := 'rule_rejected'; v_detail := 'INVALID_CAREER';
    when check_violation or string_data_right_truncation then
      v_result := 'rule_rejected'; v_detail := 'INVALID_DATA';
  end;

  if v_result is not null then
    -- el ROLLBACK al savepoint deshizo la ficha creada en este intento
    if v_created then v_student_id := null; end if;
    return qr_log_attempt(v_session.id, v_student_id, v_result, v_detail, v_step, v_age, p_now);
  end if;

  insert into scan_attempts (session_id, student_id, result, token_step, token_age_seconds, created_at)
  values (v_session.id, v_student.id, 'valid', v_step, v_age, p_now);

  return jsonb_build_object(
    'ok', true,
    'code', 'valid',
    'reason', null,
    'token_age_seconds', v_age,
    'check_in', jsonb_build_object(
      'student_code', v_student.student_code,
      'student_name', v_student.first_name || ' ' || v_student.last_name,
      'laboratory_name', v_lab.name,
      'subject_name', v_subject.name,
      'subject_level', v_subject.level,
      'subject_parallel', v_subject.parallel,
      'check_in_at', v_record.check_in_at,
      'first_time', v_created));
end;
$$;

-- ============================================================
-- Funciones públicas (RPC). Pasan now() al núcleo.
-- ============================================================

create or replace function public.qr_open_session(p_subject_id uuid, p_rotation_seconds int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    raise exception using message = 'NOT_AUTHENTICATED', errcode = '42501';
  end if;
  return qr_open_session_at(p_subject_id, p_rotation_seconds, now(), auth.uid());
end;
$$;

create or replace function public.qr_close_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    raise exception using message = 'NOT_AUTHENTICATED', errcode = '42501';
  end if;
  if not exists (select 1 from qr_sessions where id = p_session_id) then
    raise exception using message = 'QR_SESSION_NOT_FOUND', errcode = 'P0001';
  end if;
  update qr_sessions set closed_at = least(now(), closes_at)
  where id = p_session_id and closed_at is null;
end;
$$;

create or replace function public.qr_current_token(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    raise exception using message = 'NOT_AUTHENTICATED', errcode = '42501';
  end if;
  return qr_current_token_at(p_session_id, now());
end;
$$;

-- Llamable por anon (el estudiante escanea con su teléfono sin cuenta)
create or replace function public.qr_check_in(
  p_token text,
  p_student_code text,
  p_first_name text default null,
  p_last_name text default null,
  p_career_id uuid default null
)
returns jsonb
language sql
security definer
set search_path = public, extensions, pg_temp
as $$
  select public.qr_check_in_at(p_token, p_student_code, p_first_name, p_last_name, p_career_id, now())
$$;

-- ============================================================
-- Cierre automático: ahora marca checkout_source = 'auto' y cierra
-- también las sesiones QR cuya franja terminó.
-- ============================================================

create or replace function public.close_expired_sessions_at(p_now timestamptz)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  closed integer;
begin
  with candidates as (
    select distinct on (r.id)
      r.id,
      (
        ((r.check_in_at at time zone 'America/Guayaquil')::date
          + (s.slot ->> 'endTime')::time)
        at time zone 'America/Guayaquil'
      ) as end_ts
    from usage_records r
    join subjects subj on subj.id = r.subject_id
    cross join lateral jsonb_array_elements(subj.schedule) as s(slot)
    where r.check_out_at is null
      and (s.slot ->> 'day')::int
          = extract(dow from (r.check_in_at at time zone 'America/Guayaquil'))::int
    order by r.id, end_ts desc
  )
  update usage_records r
  set check_out_at = c.end_ts,
      checkout_source = 'auto'
  from candidates c
  where r.id = c.id
    and p_now > c.end_ts;

  get diagnostics closed = row_count;

  update qr_sessions set closed_at = closes_at
  where closed_at is null and closes_at <= p_now;

  return closed;
end;
$$;

create or replace function public.close_expired_sessions()
returns integer
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.close_expired_sessions_at(now())
$$;

-- ============================================================
-- Permisos de ejecución
-- (Supabase concede EXECUTE a anon/authenticated por defecto en public:
--  se revoca explícitamente y se concede solo lo necesario.)
-- ============================================================

revoke execute on function public.qr_sign(bytea, uuid, bigint) from public, anon, authenticated;
revoke execute on function public.qr_class_slot_end(jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.qr_class_cancelled(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.qr_session_json(uuid) from public, anon, authenticated;
revoke execute on function public.qr_open_session_at(uuid, int, timestamptz, uuid) from public, anon, authenticated;
revoke execute on function public.qr_current_token_at(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.qr_log_attempt(uuid, uuid, text, text, bigint, int, timestamptz) from public, anon, authenticated;
revoke execute on function public.qr_check_in_at(text, text, text, text, uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.close_expired_sessions_at(timestamptz) from public, anon, authenticated;

revoke execute on function public.qr_open_session(uuid, int) from public, anon;
revoke execute on function public.qr_close_session(uuid) from public, anon;
revoke execute on function public.qr_current_token(uuid) from public, anon;
revoke execute on function public.close_expired_sessions() from public, anon;
grant execute on function public.qr_open_session(uuid, int) to authenticated;
grant execute on function public.qr_close_session(uuid) to authenticated;
grant execute on function public.qr_current_token(uuid) to authenticated;
grant execute on function public.close_expired_sessions() to authenticated;

revoke execute on function public.qr_check_in(text, text, text, text, uuid) from public;
grant execute on function public.qr_check_in(text, text, text, text, uuid) to anon, authenticated;
-- <<< fin: migrations/qr_dynamic.sql

-- >>> archivo: migrations/rls_hardening.sql
-- ============================================================
-- MIGRACIÓN: Endurecimiento de seguridad (RLS + privilegios)
-- Ejecutar DESPUÉS de qr_dynamic.sql. Idempotente.
--
-- Antes: todas las tablas tenían políticas «using (true)» para todos
-- (cualquiera con la anon key podía leer y modificar estudiantes y
-- registros). Ahora:
--   anon          → SOLO lectura de los catálogos que usan las páginas
--                   públicas (carreras, asignaturas, laboratorios,
--                   períodos, notas de clase). Sin acceso a estudiantes,
--                   registros, sesiones QR ni intentos de escaneo; su
--                   única escritura posible es la RPC qr_check_in().
--   authenticated → acceso completo a las tablas de negocio (técnicos y
--                   docentes con cuenta en Supabase Auth). Las sesiones
--                   QR y los intentos solo se leen: se escriben mediante
--                   funciones SECURITY DEFINER. La columna «secret» de
--                   qr_sessions no es legible por nadie fuera de la BD.
-- ============================================================

-- ---------- 1. Eliminar las políticas abiertas originales ----------
drop policy if exists "periodos acceso publico" on academic_periods;
drop policy if exists "carreras acceso publico" on careers;
drop policy if exists "asignaturas acceso publico" on subjects;
drop policy if exists "docentes acceso publico" on teachers;
drop policy if exists "laboratorios acceso publico" on laboratories;
drop policy if exists "estudiantes acceso publico" on students;
drop policy if exists "registros acceso publico" on usage_records;
drop policy if exists "notas acceso publico" on class_notes;

-- ---------- 2. RLS activado en todas las tablas ----------
alter table academic_periods enable row level security;
alter table careers enable row level security;
alter table subjects enable row level security;
alter table teachers enable row level security;
alter table laboratories enable row level security;
alter table students enable row level security;
alter table usage_records enable row level security;
alter table class_notes enable row level security;
alter table qr_sessions enable row level security;
alter table scan_attempts enable row level security;

-- ---------- 3. Políticas ----------
-- anon: lectura de catálogos públicos
drop policy if exists "anon lee periodos" on academic_periods;
create policy "anon lee periodos" on academic_periods for select to anon using (true);
drop policy if exists "anon lee carreras" on careers;
create policy "anon lee carreras" on careers for select to anon using (true);
drop policy if exists "anon lee asignaturas" on subjects;
create policy "anon lee asignaturas" on subjects for select to anon using (true);
drop policy if exists "anon lee laboratorios" on laboratories;
create policy "anon lee laboratorios" on laboratories for select to anon using (true);
drop policy if exists "anon lee notas" on class_notes;
create policy "anon lee notas" on class_notes for select to anon using (true);

-- authenticated: acceso completo a las tablas de negocio
do $$
declare
  t text;
begin
  foreach t in array array['academic_periods', 'careers', 'subjects', 'teachers',
                           'laboratories', 'students', 'usage_records', 'class_notes']
  loop
    execute format('drop policy if exists "autenticados acceso total" on %I', t);
    execute format(
      'create policy "autenticados acceso total" on %I for all to authenticated '
      'using (auth.role() = ''authenticated'') with check (auth.role() = ''authenticated'')', t);
  end loop;
end $$;

-- sesiones QR e intentos: solo lectura para autenticados
drop policy if exists "autenticados leen sesiones qr" on qr_sessions;
create policy "autenticados leen sesiones qr" on qr_sessions
  for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "autenticados leen intentos" on scan_attempts;
create policy "autenticados leen intentos" on scan_attempts
  for select to authenticated using (auth.role() = 'authenticated');

-- ---------- 4. Privilegios de tabla (segunda barrera, además de RLS) ----------
revoke all on students, usage_records, qr_sessions, scan_attempts, teachers from anon;
revoke insert, update, delete, truncate, references, trigger
  on academic_periods, careers, subjects, laboratories, class_notes from anon;
grant select on academic_periods, careers, subjects, laboratories, class_notes to anon;

grant select, insert, update, delete
  on academic_periods, careers, subjects, teachers, laboratories, students, usage_records, class_notes
  to authenticated;

-- qr_sessions: solo columnas no secretas, solo lectura
revoke all on qr_sessions from authenticated;
grant select (id, subject_id, laboratory_id, rotation_seconds, opened_at, closes_at, closed_at, opened_by)
  on qr_sessions to authenticated;

revoke all on scan_attempts from authenticated;
grant select on scan_attempts to authenticated;
-- <<< fin: migrations/rls_hardening.sql

-- ---------- Tarea programada: cierre automático cada 5 minutos ----------
create extension if not exists pg_cron;

do $$ begin
  perform cron.unschedule('cerrar-sesiones-vencidas');
exception when others then null; end $$;

select cron.schedule(
  'cerrar-sesiones-vencidas',
  '*/5 * * * *',
  $$select public.close_expired_sessions()$$
);

-- >>> archivo: migrations/csuq_survey.sql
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
-- <<< fin: migrations/csuq_survey.sql

-- >>> archivo: seeds/catalogo_computo.sql
-- ============================================================
-- SEMILLA: catálogo de laboratorios de CÓMPUTO (Facultad de Mecánica)
-- GENERADO por scripts/gen-catalogo.mjs desde seeds/catalogo_computo.json
-- (transcripción del Excel del usuario). No editar a mano: edita el JSON y
-- ejecuta «node scripts/gen-catalogo.mjs && npm run sql:sync».
--
-- Idempotente: claves naturales (carrera por nombre, laboratorio por código,
-- período por nombre) y UUID deterministas para docentes y asignaturas.
-- Re-ejecutarla NO duplica filas y NO sobrescribe lo que se haya editado
-- desde la aplicación (ON CONFLICT DO NOTHING): solo agrega lo que falte.
--
-- Supuestos y pendientes de confirmar con el usuario:
--   * CAPACIDAD: 45 puestos por laboratorio es un valor PROVISIONAL
--     (marcador). Ajustarlo en Administración → Laboratorios o con
--       update laboratories set capacity = <n> where code = 'LC-MI';
--   * CARRERA de cada asignatura = la carrera «supuesta» del laboratorio en
--     que se dicta (el Excel no indica la carrera de la asignatura).
--   * Ingeniería de la Fiabilidad (LC-MI): Fila duplicada con LC-IND2 (mismo docente, horario y 20 estudiantes) que además choca con Dibujo Asistido por Computadora en LC-MI. Se siembra solo en LC-IND2: CONFIRMAR con el usuario.
--   * Asignaturas sin horario en el Excel se siembran con horario vacío: no
--     pueden abrir una sesión QR hasta que se les asigne horario.
--   * Los laboratorios antiguos (LAB-IC, LAB-RM, LAB-MET, LAB-TH) ya no se
--     siembran (si existen de una instalación anterior, no se borran).
-- ============================================================

-- ---------- Carreras ----------
insert into careers (name) values
  ('Ingeniería en Mantenimiento Industrial'),
  ('Ingeniería Industrial'),
  ('Ingeniería Mecánica'),
  ('Ingeniería Automotriz')
on conflict (name) do nothing;

-- ---------- Período académico vigente ----------
-- Se crea activo solo si no hay otro período activo (índice único).
insert into academic_periods (name, start_date, end_date, is_active)
select 'Septiembre 2026 - Febrero 2027', date '2026-09-01', date '2027-02-28',
       not exists (select 1 from academic_periods where is_active)
on conflict (name) do nothing;

-- ---------- Laboratorios de cómputo ----------
-- capacity = 45: PROVISIONAL, confirmar con el usuario.
insert into laboratories (code, name, location, capacity) values
  ('LC-MI', 'Laboratorio de Cómputo de Mantenimiento Industrial', 'Facultad de Mecánica', 45),
  ('LC-IND1', 'Laboratorio de Cómputo de Industrial 1', 'Facultad de Mecánica', 45),
  ('LC-IND2', 'Laboratorio de Cómputo de Industrial 2', 'Facultad de Mecánica', 45),
  ('LC-MEC1', 'Laboratorio de Cómputo de Mecánica 1', 'Facultad de Mecánica', 45),
  ('LC-MEC2', 'Laboratorio de Cómputo de Mecánica 2', 'Facultad de Mecánica', 45),
  ('LC-AUT', 'Laboratorio de Cómputo de Automotriz', 'Facultad de Mecánica', 45)
on conflict (code) do nothing;

-- ---------- Docentes ----------
insert into teachers (id, full_name) values
  ('4379727f-6c43-a16d-cec4-63759fd0afa4', 'Jairo René Jácome Tinoco'),
  ('a5a1f6c5-4e94-1f0a-96d9-e3eeedc434d7', 'Santiago Choto Chariguaman'),
  ('1704f760-2f8b-19c9-85d5-570c097906bb', 'César Gallegos'),
  ('3efcac0e-c504-4fb8-2105-5411fb8321d7', 'Santiago López'),
  ('fe3a73ba-0e69-4a38-b8a3-d9dd27f8f237', 'Miguel Aquino'),
  ('c7592b6f-f576-b782-6188-cf79b9c67264', 'Diego Barba Maji'),
  ('05758cca-1c33-49eb-3794-602b95bb04aa', 'Alexandra Pazmiño Armijos'),
  ('2bbbeaff-189b-3a8f-2b44-39d278b09c98', 'Gabriela Mafla'),
  ('3382a70d-20b3-7f0a-40cb-8ebb143d6786', 'Geovanny Novillo Andrade'),
  ('cbe39ecf-b67b-45c7-b880-f7e9bafc3f13', 'Jorge Buñay Guamán'),
  ('e299c407-d48b-7ec1-bfbc-4388668a0aed', 'Miguel Escobar'),
  ('499b2a38-5a75-1696-b9fc-2de501c480f7', 'Blanca Hidalgo'),
  ('25d1ba31-385f-f717-b870-77dc6e325841', 'Edwin Rodolfo Pozo Safla'),
  ('b2582372-357c-aa67-e86c-81b6926f7a54', 'Carlos Alberto Gallardo Naula'),
  ('edb6447d-e1b4-ed21-d8f5-5a152bc144af', 'Ángel Guamán Lozano'),
  ('91153b2e-7de8-3841-a21c-fcda8a831ac3', 'Bryan Guananga'),
  ('ab7b73e6-5662-aa8a-996c-dc654387d314', 'Eugenia Naranjo')
on conflict (id) do nothing;
-- Docentes sin asignatura en el Excel: Bryan Guananga (LC-IND1), Eugenia Naranjo (LC-IND1).

-- ---------- Asignaturas ----------
-- carrera = carrera supuesta del laboratorio (ver encabezado)
insert into subjects (id, name, career_id, laboratory_id, teacher_id, level, parallel, enrolled, schedule)
select v.id::uuid, v.name, c.id, l.id, v.teacher_id::uuid, v.level::int, v.parallel, v.enrolled::int, v.schedule::jsonb
from (values
  ('facc98d1-ae94-17fd-9227-266e20e406c5', 'Fundamentos de Programación', 'LC-MI', 'Ingeniería en Mantenimiento Industrial', '4379727f-6c43-a16d-cec4-63759fd0afa4', 1, '1', 27, '[{"day":1,"startTime":"09:00","endTime":"11:00"},{"day":3,"startTime":"09:00","endTime":"11:00"}]'),
  -- Termina a las 19:00: el sistema original solo admite hasta las 18:00
  ('97934887-e17a-96f0-630d-40d5ed30706e', 'Programación', 'LC-MI', 'Ingeniería en Mantenimiento Industrial', '4379727f-6c43-a16d-cec4-63759fd0afa4', 2, '1', 15, '[{"day":2,"startTime":"17:00","endTime":"19:00"},{"day":4,"startTime":"17:00","endTime":"19:00"}]'),
  ('e05fd860-9f80-7286-5af3-e190a104d78c', 'Programación', 'LC-MI', 'Ingeniería en Mantenimiento Industrial', '4379727f-6c43-a16d-cec4-63759fd0afa4', 2, '2', 15, '[{"day":4,"startTime":"11:00","endTime":"13:00"},{"day":5,"startTime":"11:00","endTime":"13:00"}]'),
  ('11e5445d-6066-114d-a22e-9d15788aff0f', 'Dibujo Técnico', 'LC-MI', 'Ingeniería en Mantenimiento Industrial', 'a5a1f6c5-4e94-1f0a-96d9-e3eeedc434d7', 2, '1', 35, '[{"day":3,"startTime":"11:00","endTime":"13:00"},{"day":4,"startTime":"09:00","endTime":"11:00"}]'),
  ('86344f80-e450-ac0f-2fc3-290a176bb5d6', 'Dibujo Asistido por Computadora', 'LC-MI', 'Ingeniería en Mantenimiento Industrial', 'a5a1f6c5-4e94-1f0a-96d9-e3eeedc434d7', 3, '1', 22, '[{"day":1,"startTime":"07:00","endTime":"09:00"},{"day":4,"startTime":"07:00","endTime":"09:00"},{"day":5,"startTime":"07:00","endTime":"09:00"}]'),
  -- Fila repetida en Mantenimiento Industrial
  ('13da4ab7-aee0-f952-1791-e63eab948e74', 'Ingeniería de la Fiabilidad', 'LC-IND2', 'Ingeniería Industrial', '1704f760-2f8b-19c9-85d5-570c097906bb', 7, '1', 20, '[{"day":1,"startTime":"07:00","endTime":"09:00"},{"day":5,"startTime":"07:00","endTime":"09:00"}]'),
  ('49597c5f-81fb-f8f0-c217-cd50e75bb43e', 'Fundamentos de Programación', 'LC-IND2', 'Ingeniería Industrial', '4379727f-6c43-a16d-cec4-63759fd0afa4', 3, '1', 20, '[{"day":3,"startTime":"07:00","endTime":"09:00"},{"day":5,"startTime":"09:00","endTime":"11:00"}]'),
  ('73a27a69-0590-37a0-6d0a-bd06857b7f21', 'CAD', 'LC-MEC2', 'Ingeniería Mecánica', '3efcac0e-c504-4fb8-2105-5411fb8321d7', 2, '2', 23, '[{"day":1,"startTime":"15:00","endTime":"17:00"}]'),
  -- El Excel dice 'lunes de 07H00' sin hora de fin: esa franja no se cargó. Sin PAO ni paralelo
  ('ae004f38-4c5c-1190-28a9-93d5b2c4ac91', 'Mecanismos', 'LC-MEC2', 'Ingeniería Mecánica', '3efcac0e-c504-4fb8-2105-5411fb8321d7', null, null, 20, '[{"day":4,"startTime":"14:00","endTime":"16:00"}]'),
  -- Sin PAO ni paralelo
  ('a64248af-f736-fef9-ae90-beb20473ed42', 'MEF', 'LC-MEC2', 'Ingeniería Mecánica', 'fe3a73ba-0e69-4a38-b8a3-d9dd27f8f237', null, null, 20, '[{"day":3,"startTime":"14:00","endTime":"16:00"},{"day":5,"startTime":"07:00","endTime":"09:00"}]'),
  -- Sin horario en el Excel
  ('bdddd4c0-bbd9-9cc4-32b2-217844b72715', 'Vibraciones Mecánicas', 'LC-MEC2', 'Ingeniería Mecánica', 'c7592b6f-f576-b782-6188-cf79b9c67264', 7, '1', 24, '[]'),
  -- Sin horario en el Excel
  ('219561a3-869a-6ef6-33d8-2549963be004', 'Metodología de la Investigación', 'LC-MEC2', 'Ingeniería Mecánica', 'c7592b6f-f576-b782-6188-cf79b9c67264', 2, '1', 13, '[]'),
  ('e18a5720-1ec8-9298-3976-11a01ba23f12', 'Electrónica', 'LC-MEC2', 'Ingeniería Mecánica', '05758cca-1c33-49eb-3794-602b95bb04aa', 7, '1', 34, '[{"day":1,"startTime":"09:00","endTime":"11:00"},{"day":2,"startTime":"11:00","endTime":"13:00"},{"day":5,"startTime":"11:00","endTime":"13:00"}]'),
  ('8e0e0461-b33c-48e0-a70a-ca265ac3ed62', 'Instrumentación', 'LC-MEC2', 'Ingeniería Mecánica', '2bbbeaff-189b-3a8f-2b44-39d278b09c98', 6, '1', 20, '[{"day":3,"startTime":"09:00","endTime":"11:00"}]'),
  -- Sin horario, PAO ni paralelo en el Excel
  ('7cab5c65-26e7-778d-5ca2-aaad4fdfcfe4', 'Estructuras Metálicas', 'LC-MEC2', 'Ingeniería Mecánica', '3382a70d-20b3-7f0a-40cb-8ebb143d6786', null, null, 43, '[]'),
  ('be8ff2ef-81c8-45ad-c1d6-8369b222df5d', 'Métodos Numéricos', 'LC-MEC1', 'Ingeniería Mecánica', 'cbe39ecf-b67b-45c7-b880-f7e9bafc3f13', 4, '1', 17, '[{"day":2,"startTime":"11:00","endTime":"13:00"},{"day":3,"startTime":"11:00","endTime":"13:00"},{"day":5,"startTime":"11:00","endTime":"13:00"}]'),
  ('15cb257e-0ea6-1bdf-aaf4-60c22e39dea2', 'Álgebra Lineal', 'LC-MEC1', 'Ingeniería Mecánica', 'cbe39ecf-b67b-45c7-b880-f7e9bafc3f13', 1, '1', 32, '[{"day":3,"startTime":"07:00","endTime":"09:00"}]'),
  ('c879ba12-6e3f-7d0c-b9c8-3faf065995e0', 'Estadística', 'LC-MEC1', 'Ingeniería Mecánica', 'cbe39ecf-b67b-45c7-b880-f7e9bafc3f13', 5, '1', 28, '[{"day":5,"startTime":"09:00","endTime":"11:00"}]'),
  ('91482300-e0e6-9cdc-4151-e9dd901b8d14', 'Dibujo Asistido por Computadora', 'LC-MEC1', 'Ingeniería Mecánica', 'e299c407-d48b-7ec1-bfbc-4388668a0aed', 2, '1', 19, '[{"day":1,"startTime":"15:00","endTime":"17:00"}]'),
  -- Sin PAO
  ('435e41a5-c9af-a61a-3d25-d18df46e5fa9', 'Fundamentos de Programación', 'LC-MEC1', 'Ingeniería Mecánica', '499b2a38-5a75-1696-b9fc-2de501c480f7', null, '1', 30, '[{"day":1,"startTime":"07:00","endTime":"09:00"},{"day":4,"startTime":"07:00","endTime":"09:00"}]'),
  -- Sin PAO
  ('52a54f60-e54f-a955-e557-40a9170fb7dd', 'Fundamentos de Programación', 'LC-MEC1', 'Ingeniería Mecánica', '499b2a38-5a75-1696-b9fc-2de501c480f7', null, '2', 6, '[{"day":2,"startTime":"15:00","endTime":"17:00"},{"day":4,"startTime":"15:00","endTime":"17:00"}]'),
  -- Sin PAO
  ('0e7fe5bb-a0ad-9a85-818a-ae2a5da7b1e3', 'Fundamentos de Programación', 'LC-MEC1', 'Ingeniería Mecánica', '499b2a38-5a75-1696-b9fc-2de501c480f7', null, '3', 21, '[{"day":1,"startTime":"11:00","endTime":"13:00"},{"day":5,"startTime":"07:00","endTime":"09:00"}]'),
  ('3b7f5388-f1b0-1c3b-9a84-55ef2dac46a1', 'Diseño Automotriz', 'LC-AUT', 'Ingeniería Automotriz', '25d1ba31-385f-f717-b870-77dc6e325841', 7, '1', 21, '[{"day":3,"startTime":"07:00","endTime":"09:00"},{"day":4,"startTime":"07:00","endTime":"09:00"},{"day":5,"startTime":"07:00","endTime":"09:00"}]'),
  -- El Excel dice '15H00 a 178H00': se tomó 17:00
  ('12eeee45-8632-10f1-4511-eb07f991f7d0', 'Diseño Automotriz', 'LC-AUT', 'Ingeniería Automotriz', '25d1ba31-385f-f717-b870-77dc6e325841', 7, '2', 23, '[{"day":2,"startTime":"15:00","endTime":"17:00"},{"day":3,"startTime":"09:00","endTime":"11:00"},{"day":4,"startTime":"11:00","endTime":"13:00"}]'),
  ('9149d784-9331-f0b6-1fbd-84bf807ef0d8', 'DAC', 'LC-AUT', 'Ingeniería Automotriz', '25d1ba31-385f-f717-b870-77dc6e325841', 2, '1', 31, '[{"day":2,"startTime":"09:00","endTime":"11:00"},{"day":2,"startTime":"13:00","endTime":"15:00"},{"day":3,"startTime":"11:00","endTime":"13:00"}]'),
  -- Jueves de 13:00 a 17:00 (4 horas), tal como está en el Excel
  ('8317bff1-8dd8-a78d-7c60-e469f882fad0', 'DAC', 'LC-AUT', 'Ingeniería Automotriz', 'b2582372-357c-aa67-e86c-81b6926f7a54', 2, '2', 24, '[{"day":4,"startTime":"13:00","endTime":"17:00"},{"day":5,"startTime":"13:00","endTime":"15:00"}]'),
  ('6c0c3d5e-5307-e7bd-5bcd-0a9e1763ad82', 'Fundamentos de Programación', 'LC-AUT', 'Ingeniería Automotriz', '499b2a38-5a75-1696-b9fc-2de501c480f7', 1, '1', 27, '[{"day":1,"startTime":"15:00","endTime":"17:00"},{"day":3,"startTime":"15:00","endTime":"17:00"}]'),
  ('4685513d-3a37-3a85-26a1-ad622ebf99bd', 'Simulación de Procesos', 'LC-IND1', 'Ingeniería Industrial', 'edb6447d-e1b4-ed21-d8f5-5a152bc144af', 8, '1', 26, '[{"day":3,"startTime":"07:00","endTime":"09:00"},{"day":4,"startTime":"07:00","endTime":"09:00"},{"day":5,"startTime":"11:00","endTime":"13:00"}]')
) as v(id, name, lab_code, career, teacher_id, level, parallel, enrolled, schedule)
join laboratories l on l.code = v.lab_code
join careers c on c.name = v.career
on conflict (id) do nothing;
-- <<< fin: seeds/catalogo_computo.sql
