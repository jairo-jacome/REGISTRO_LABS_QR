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
