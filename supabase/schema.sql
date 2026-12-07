-- ============================================================
-- REGISTRO DE LABORATORIOS · Esquema para Supabase (PostgreSQL)
-- ESPOCH · Facultad de Mecánica
-- Ejecutar en: Supabase Dashboard → SQL Editor → New query
-- ============================================================

-- ---------- Períodos académicos ----------
-- Solo puede haber UNO activo: el admin lo activa al iniciar el semestre.

create table if not exists academic_periods (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false,
  constraint period_dates check (end_date > start_date)
);

-- Garantiza un solo período activo a nivel de BD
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

-- Cada asignatura: carrera + laboratorio + horario (L–V, 07:00–20:00).
-- El docente se asigna al registrar el docente (queda referenciado aquí).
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

-- Un estudiante puede ocupar varios laboratorios a la vez («Registrar otro
-- laboratorio»), pero nunca dos sesiones activas en el MISMO laboratorio
create unique index if not exists uniq_active_session_per_student_lab
  on usage_records (student_id, laboratory_id) where check_out_at is null;

-- ---------- Notas de clase del calendario ----------
-- Suspensiones («esta clase no va a haber» con su motivo) y anotaciones
-- sobre una asignatura en una fecha concreta.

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
-- Política inicial (HISTÓRICA): lectura y escritura para usuarios anónimos.
-- ⚠ Es insegura: migrations/rls_hardening.sql la elimina y la reemplaza por
-- políticas por rol. Para una instalación nueva usa INSTALAR_TODO.sql, que
-- ya incluye el endurecimiento.

alter table academic_periods enable row level security;
alter table careers enable row level security;
alter table subjects enable row level security;
alter table teachers enable row level security;
alter table laboratories enable row level security;
alter table students enable row level security;
alter table usage_records enable row level security;
alter table class_notes enable row level security;

create policy "periodos acceso publico" on academic_periods for all using (true) with check (true);
create policy "carreras acceso publico" on careers for all using (true) with check (true);
create policy "asignaturas acceso publico" on subjects for all using (true) with check (true);
create policy "docentes acceso publico" on teachers for all using (true) with check (true);
create policy "laboratorios acceso publico" on laboratories for all using (true) with check (true);
create policy "estudiantes acceso publico" on students for all using (true) with check (true);
create policy "registros acceso publico" on usage_records for all using (true) with check (true);
create policy "notas acceso publico" on class_notes for all using (true) with check (true);

-- ---------- Realtime ----------

alter publication supabase_realtime add table usage_records;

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
