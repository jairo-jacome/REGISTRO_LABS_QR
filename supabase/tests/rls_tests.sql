-- ============================================================
-- Pruebas de RLS y privilegios por rol (anon / authenticated).
-- ============================================================
\set ON_ERROR_STOP 1
\set auth_claims '''{"role":"authenticated","sub":"aaaaaaaa-0000-4000-8000-00000000ffff"}'''
\set anon_claims '''{"role":"anon"}'''

-- No queda ninguna política abierta para todos los roles
select tap.eq((select count(*)::text from pg_policies
               where schemaname = 'public' and 'public' = any(roles)),
              '0', 'no quedan políticas «using (true)» para PUBLIC');
select tap.eq((select count(*)::text from pg_tables
               where schemaname = 'public' and not rowsecurity
                 and tablename in ('academic_periods','careers','subjects','teachers','laboratories',
                                   'students','usage_records','class_notes','qr_sessions','scan_attempts')),
              '0', 'RLS activado en las 10 tablas');

-- Privilegios EXECUTE (no solo el chequeo interno de auth.role())
select tap.ok(not has_function_privilege('anon', f, 'execute'), 'anon sin EXECUTE en ' || f)
from unnest(array[
  'public.qr_open_session(uuid,integer)', 'public.qr_close_session(uuid)', 'public.qr_current_token(uuid)',
  'public.close_expired_sessions()', 'public.qr_check_in_at(text,text,text,text,uuid,timestamp with time zone)',
  'public.qr_open_session_at(uuid,integer,timestamp with time zone,uuid)',
  'public.qr_current_token_at(uuid,timestamp with time zone)', 'public.qr_sign(bytea,uuid,bigint)',
  'public.qr_log_attempt(uuid,uuid,text,text,bigint,integer,timestamp with time zone)',
  'public.close_expired_sessions_at(timestamp with time zone)']) as f;
select tap.ok(not has_function_privilege('authenticated', f, 'execute'), 'authenticated sin EXECUTE en ' || f)
from unnest(array[
  'public.qr_check_in_at(text,text,text,text,uuid,timestamp with time zone)',
  'public.qr_open_session_at(uuid,integer,timestamp with time zone,uuid)',
  'public.qr_sign(bytea,uuid,bigint)', 'public.qr_log_attempt(uuid,uuid,text,text,bigint,integer,timestamp with time zone)']) as f;
select tap.ok(has_function_privilege('anon', 'public.qr_check_in(text,text,text,text,uuid)', 'execute'),
              'anon con EXECUTE en qr_check_in');
select tap.ok(has_function_privilege('authenticated', 'public.qr_open_session(uuid,integer)', 'execute'),
              'authenticated con EXECUTE en qr_open_session');
select tap.ok(not has_column_privilege('authenticated', 'public.qr_sessions', 'secret', 'select'),
              'authenticated sin SELECT sobre qr_sessions.secret');
select tap.ok(exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'public' and p.proname = 'qr_check_in'
                        and p.prosecdef and array_to_string(p.proconfig, ',') like 'search_path=%'),
              'qr_check_in es SECURITY DEFINER con search_path fijo');

-- ---------- anon ----------
select set_config('request.jwt.claims', :anon_claims, false);
set role anon;
select tap.denied('select * from students', 'anon no lee students');
select tap.denied('select * from usage_records', 'anon no lee usage_records');
select tap.denied('select * from qr_sessions', 'anon no lee qr_sessions');
select tap.denied('select * from scan_attempts', 'anon no lee scan_attempts');
select tap.denied('select * from teachers', 'anon no lee teachers');
select tap.denied('insert into students (student_code, first_name, last_name) values (''4444'', ''X'', ''Y'')',
                  'anon no inserta estudiantes');
select tap.denied('insert into usage_records (student_id, laboratory_id) select id, id from careers limit 1',
                  'anon no inserta registros de uso');
select tap.denied('insert into careers (name) values (''Hack'')', 'anon no inserta carreras');
select tap.denied('update laboratories set capacity = 1', 'anon no modifica laboratorios');
select tap.denied('delete from subjects', 'anon no borra asignaturas');
select tap.denied('update academic_periods set is_active = true', 'anon no activa períodos');
select tap.lives('select * from careers', 'anon lee carreras');
select tap.lives('select * from subjects', 'anon lee asignaturas');
select tap.lives('select * from laboratories', 'anon lee laboratorios');
select tap.lives('select * from academic_periods', 'anon lee períodos');
select tap.lives('select * from class_notes', 'anon lee notas de clase');
reset role;

-- Segunda barrera: aunque alguien volviera a conceder SELECT a anon,
-- RLS sigue ocultando las filas (no hay política para anon).
begin;
grant select on students, usage_records to anon;
select set_config('request.jwt.claims', :anon_claims, true);
set local role anon;
select (select count(*) from students) as anon_students,
       (select count(*) from usage_records) as anon_records \gset
rollback;
select tap.ok((select count(*) from students) > 0 and (select count(*) from usage_records) > 0,
              'control: hay estudiantes y registros en la base');
select tap.eq(:'anon_students', '0', 'RLS: anon con GRANT accidental sigue sin ver estudiantes');
select tap.eq(:'anon_records', '0', 'RLS: anon con GRANT accidental sigue sin ver registros');

-- ---------- authenticated ----------
select set_config('request.jwt.claims', :auth_claims, false);
set role authenticated;
select tap.lives('select * from students', 'authenticated lee students');
select tap.lives('insert into students (student_code, first_name, last_name) values (''4444'', ''Ana'', ''Test'')',
                 'authenticated crea estudiantes');
select tap.lives('update students set first_name = ''Ana M.'' where student_code = ''4444''', 'authenticated edita estudiantes');
select tap.lives('select * from usage_records', 'authenticated lee usage_records');
select tap.lives('update laboratories set location = location', 'authenticated administra laboratorios');
select tap.lives('select * from scan_attempts', 'authenticated lee los intentos de escaneo');
select tap.lives('delete from students where student_code = ''4444''', 'authenticated elimina estudiantes');
select tap.denied('select secret from qr_sessions', 'authenticated no puede leer el secreto de las sesiones QR');
select tap.lives('select id, rotation_seconds, closes_at from qr_sessions', 'authenticated lee las columnas no secretas');
select tap.denied('insert into scan_attempts (result) values (''valid'')', 'authenticated no puede fabricar intentos');
select tap.denied('update qr_sessions set closed_at = null', 'authenticated no modifica sesiones QR directamente');
select tap.denied('delete from scan_attempts', 'authenticated no borra intentos de escaneo');
reset role;

-- Un rol «authenticated» sin claims válidos no pasa la política
select set_config('request.jwt.claims', :anon_claims, false);
set role authenticated;
select tap.eq((select count(*)::text from careers), '0', 'política exige auth.role() = authenticated');
reset role;
select set_config('request.jwt.claims', '', false);
