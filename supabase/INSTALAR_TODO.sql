-- ================================================================
-- REGISTRO DE LABORATORIOS · INSTALACIÓN COMPLETA (todo en uno)
-- ESPOCH · Facultad de Mecánica
--
-- Pega TODO este archivo en: Supabase → SQL Editor → New query → Run.
-- Crea todas las tablas, seguridad, tiempo real, el cierre automático
-- de sesiones y los datos iniciales. Se puede ejecutar en una base
-- vacía o volver a ejecutar sin romper nada (usa IF NOT EXISTS).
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
  schedule jsonb not null default '[]'::jsonb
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

do $$ begin
  create policy "periodos acceso publico" on academic_periods for all using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "carreras acceso publico" on careers for all using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "asignaturas acceso publico" on subjects for all using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "docentes acceso publico" on teachers for all using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "laboratorios acceso publico" on laboratories for all using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "estudiantes acceso publico" on students for all using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "registros acceso publico" on usage_records for all using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "notas acceso publico" on class_notes for all using (true) with check (true);
exception when duplicate_object then null; end $$;

-- ---------- Realtime ----------
do $$ begin
  alter publication supabase_realtime add table usage_records;
exception when duplicate_object then null; end $$;

-- ---------- Cierre automático de sesiones al terminar la clase ----------
create extension if not exists pg_cron;

create or replace function public.close_expired_sessions()
returns integer
language plpgsql
security definer
set search_path = public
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
          = extract(isodow from (r.check_in_at at time zone 'America/Guayaquil'))::int
    order by r.id, end_ts desc
  )
  update usage_records r
  set check_out_at = c.end_ts
  from candidates c
  where r.id = c.id
    and now() > c.end_ts;

  get diagnostics closed = row_count;
  return closed;
end;
$$;

do $$ begin
  perform cron.unschedule('cerrar-sesiones-vencidas');
exception when others then null; end $$;

select cron.schedule(
  'cerrar-sesiones-vencidas',
  '*/5 * * * *',
  $$select public.close_expired_sessions()$$
);

-- ---------- Datos iniciales (ESPOCH · Facultad de Mecánica) ----------
insert into careers (name) values
  ('Ingeniería Mecánica'),
  ('Ingeniería Industrial'),
  ('Ingeniería en Mantenimiento Industrial'),
  ('Ingeniería Automotriz')
on conflict (name) do nothing;

insert into laboratories (code, name, location, capacity) values
  ('LAB-IC',  'Laboratorio de Instrumentación y Control',     'Facultad de Mecánica', 40),
  ('LAB-RM',  'Laboratorio de Resistencia de Materiales',     'Facultad de Mecánica', 40),
  ('LAB-MET', 'Laboratorio de Metrología',                    'Facultad de Mecánica', 40),
  ('LAB-TH',  'Laboratorio de Turbomaquinaria e Hidráulica',  'Facultad de Mecánica', 40)
on conflict (code) do nothing;

insert into academic_periods (name, start_date, end_date, is_active) values
  ('Marzo - Julio 2026', '2026-03-01', '2026-07-31', true)
on conflict (name) do nothing;
