-- ============================================================
-- Pruebas de la encuesta CSUQ (supabase/migrations/csuq_survey.sql):
-- estados de csuq_submit, uso real (sin filas simuladas), RLS y
-- privilegios por rol. Se ejecuta como superusuario y cambia de rol con
-- SET ROLE para las pruebas por rol.
-- ============================================================
\set ON_ERROR_STOP 1
set client_min_messages = notice;
\set auth_claims '''{"role":"authenticated","sub":"aaaaaaaa-0000-4000-8000-00000000ffff"}'''
\set anon_claims '''{"role":"anon"}'''
-- 16 respuestas válidas (el ítem 15 «No aplica»)
\set ok_answers 'array[1,2,3,2,1,2,3,4,2,3,2,2,1,1,null,2]::smallint[]'

-- ---------- Datos de prueba ----------
delete from csuq_responses;
update survey_settings set csuq_open = false, require_usage = true;

insert into laboratories (id, code, name, capacity, is_active) values
  ('cccccccc-0000-4000-8000-0000000000a1', 'CSUQ-L1', 'Lab CSUQ', 40, true)
on conflict (id) do nothing;

delete from students where student_code in ('7701', '7702', '7703', '7704');
insert into students (id, student_code, first_name, last_name) values
  ('cccccccc-0000-4000-8000-000000000101', '7701', 'Con', 'Uso'),
  ('cccccccc-0000-4000-8000-000000000102', '7702', 'Sin', 'Uso'),
  ('cccccccc-0000-4000-8000-000000000103', '7703', 'Solo', 'Simulado'),
  ('cccccccc-0000-4000-8000-000000000104', '7704', 'Otro', 'Con uso');

-- 7701: dos registros reales; 7704: uno real
insert into usage_records (student_id, laboratory_id, check_in_at, check_out_at) values
  ('cccccccc-0000-4000-8000-000000000101', 'cccccccc-0000-4000-8000-0000000000a1', '2026-12-01 10:00-05', '2026-12-01 11:00-05'),
  ('cccccccc-0000-4000-8000-000000000101', 'cccccccc-0000-4000-8000-0000000000a1', '2026-12-02 10:00-05', '2026-12-02 11:00-05'),
  ('cccccccc-0000-4000-8000-000000000104', 'cccccccc-0000-4000-8000-0000000000a1', '2026-12-02 10:00-05', '2026-12-02 11:00-05');

-- ---------- Estructura ----------
select tap.eq((select count(*)::text from survey_settings), '1', 'survey_settings tiene exactamente una fila');
select tap.fails('insert into survey_settings (id) values (2)', '23514', 'survey_settings es singleton (id = 1)');
select tap.eq((select count(*)::text from pg_tables
               where schemaname = 'public' and rowsecurity
                 and tablename in ('survey_settings', 'csuq_responses')),
              '2', 'RLS activado en survey_settings y csuq_responses');
select tap.ok((select count(*) = 2 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname in ('csuq_status', 'csuq_submit')
                 and p.prosecdef and array_to_string(p.proconfig, ',') like 'search_path=public%'),
              'csuq_status y csuq_submit son SECURITY DEFINER con search_path fijo');
select tap.fails(format('insert into csuq_responses (student_id, answers, usage_count) values (%L, %s, 0)',
                        'cccccccc-0000-4000-8000-000000000104', 'array[1,2,3]::smallint[]'),
                 '23514', 'check: las respuestas deben ser 16');
select tap.fails(format('insert into csuq_responses (student_id, answers, usage_count) values (%L, %s, 0)',
                        'cccccccc-0000-4000-8000-000000000104',
                        'array[1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,1]::smallint[]'),
                 '23514', 'check: valores fuera de 1..7 rechazados');

-- ---------- Privilegios EXECUTE ----------
select tap.ok(has_function_privilege('anon', 'public.csuq_status()', 'execute'), 'anon con EXECUTE en csuq_status');
select tap.ok(has_function_privilege('anon', 'public.csuq_submit(text,smallint[],uuid,text)', 'execute'),
              'anon con EXECUTE en csuq_submit');
select tap.ok(has_function_privilege('authenticated', 'public.csuq_submit(text,smallint[],uuid,text)', 'execute'),
              'authenticated con EXECUTE en csuq_submit');
select tap.ok(not has_function_privilege('anon', 'public.survey_settings_touch()', 'execute'),
              'anon sin EXECUTE en survey_settings_touch');

-- ---------- Encuesta cerrada ----------
select set_config('request.jwt.claims', :anon_claims, false);
set role anon;
select tap.eq(public.csuq_status()::text, 'false', 'csuq_status = false con la encuesta cerrada');
select tap.eq(public.csuq_submit('7701', :ok_answers, null, null), 'closed', 'encuesta cerrada → closed');
reset role;

update survey_settings set csuq_open = true;

-- ---------- Encuesta abierta (anon, como la página pública) ----------
select set_config('request.jwt.claims', :anon_claims, false);
set role anon;
select tap.eq(public.csuq_status()::text, 'true', 'csuq_status = true con la encuesta abierta');
select tap.eq(public.csuq_submit('7799', :ok_answers, null, null), 'not_registered', 'código desconocido → not_registered');
select tap.eq(public.csuq_submit('ab12', :ok_answers, null, null), 'invalid', 'código no numérico → invalid');
select tap.eq(public.csuq_submit('123', :ok_answers, null, null), 'invalid', 'código de 3 dígitos → invalid');
select tap.eq(public.csuq_submit('7701', array[1,2,3,4,5,6,7,1,2,3,4,5,6,7,1]::smallint[], null, null),
              'invalid', '15 respuestas → invalid');
select tap.eq(public.csuq_submit('7701', array[1,2,3,4,5,6,7,1,2,3,4,5,6,7,1,2,3]::smallint[], null, null),
              'invalid', '17 respuestas → invalid');
select tap.eq(public.csuq_submit('7701', array[1,2,3,4,5,6,7,1,2,3,4,5,6,7,1,8]::smallint[], null, null),
              'invalid', 'valor 8 → invalid');
select tap.eq(public.csuq_submit('7701', array[0,2,3,4,5,6,7,1,2,3,4,5,6,7,1,2]::smallint[], null, null),
              'invalid', 'valor 0 → invalid');
select tap.eq(public.csuq_submit('7701', null, null, null), 'invalid', 'respuestas NULL → invalid');
select tap.eq(public.csuq_submit('7701', array[[1,2,3,4,5,6,7,1],[2,3,4,5,6,7,1,2]]::smallint[], null, null),
              'invalid', 'arreglo de 2 dimensiones → invalid');
select tap.eq(public.csuq_submit('7701', :ok_answers, null, repeat('x', 1001)), 'invalid', 'comentario de 1001 caracteres → invalid');
select tap.eq(public.csuq_submit('7701', :ok_answers, 'cccccccc-0000-4000-8000-0000000000ff', null),
              'invalid', 'laboratorio inexistente → invalid');
select tap.eq(public.csuq_submit('7702', :ok_answers, null, null), 'no_usage', 'sin registros de uso → no_usage');
reset role;

-- Filas simuladas: no cuentan como uso (la columna solo existe en esta prueba)
alter table usage_records add column if not exists simulated boolean not null default false;
insert into usage_records (student_id, laboratory_id, check_in_at, check_out_at, simulated) values
  ('cccccccc-0000-4000-8000-000000000103', 'cccccccc-0000-4000-8000-0000000000a1', '2026-12-03 10:00-05', '2026-12-03 11:00-05', true),
  ('cccccccc-0000-4000-8000-000000000101', 'cccccccc-0000-4000-8000-0000000000a1', '2026-12-03 10:00-05', '2026-12-03 11:00-05', true);

select set_config('request.jwt.claims', :anon_claims, false);
set role anon;
select tap.eq(public.csuq_submit('7703', :ok_answers, null, null), 'no_usage', 'solo registros simulados → no_usage');
select tap.eq(public.csuq_submit(' 7701 ', :ok_answers, 'cccccccc-0000-4000-8000-0000000000a1', '  Más rápido  '),
              'ok', 'estudiante con uso → ok (código con espacios)');
select tap.eq(public.csuq_submit('7701', :ok_answers, null, null), 'already_answered', 'segundo envío → already_answered');
reset role;

select tap.eq((select answers::text from csuq_responses where student_id = 'cccccccc-0000-4000-8000-000000000101'),
              '{1,2,3,2,1,2,3,4,2,3,2,2,1,1,NULL,2}', 'respuestas guardadas en orden («No aplica» = NULL)');
select tap.eq((select usage_count::text from csuq_responses where student_id = 'cccccccc-0000-4000-8000-000000000101'),
              '2', 'usage_count = 2 (excluye el registro simulado)');
select tap.eq((select comment from csuq_responses where student_id = 'cccccccc-0000-4000-8000-000000000101'),
              'Más rápido', 'comentario guardado sin espacios sobrantes');
select tap.eq((select laboratory_id::text from csuq_responses where student_id = 'cccccccc-0000-4000-8000-000000000101'),
              'cccccccc-0000-4000-8000-0000000000a1', 'laboratorio guardado');

-- require_usage = false: se admite a quien no tiene registros
update survey_settings set require_usage = false;
select set_config('request.jwt.claims', :anon_claims, false);
set role anon;
select tap.eq(public.csuq_submit('7702', :ok_answers, null, ''), 'ok', 'require_usage = false → sin uso se admite');
reset role;
select tap.eq((select coalesce(comment, '<null>') || '/' || usage_count from csuq_responses
               where student_id = 'cccccccc-0000-4000-8000-000000000102'),
              '<null>/0', 'comentario vacío → NULL y usage_count = 0');
update survey_settings set require_usage = true;

-- ---------- anon: sin acceso directo a las tablas ----------
select set_config('request.jwt.claims', :anon_claims, false);
set role anon;
select tap.denied('select * from csuq_responses', 'anon no lee csuq_responses');
select tap.denied('select * from survey_settings', 'anon no lee survey_settings');
select tap.denied(format('insert into csuq_responses (student_id, answers, usage_count) values (%L, %s, 1)',
                         'cccccccc-0000-4000-8000-000000000104', :'ok_answers'),
                  'anon no inserta respuestas directamente');
select tap.denied('update survey_settings set csuq_open = false', 'anon no abre/cierra la encuesta');
select tap.denied('delete from csuq_responses', 'anon no borra respuestas');
reset role;

-- ---------- authenticated ----------
select set_config('request.jwt.claims', :auth_claims, false);
set role authenticated;
select tap.eq((select count(*)::text from csuq_responses), '2', 'authenticated lee las respuestas');
select tap.lives('select r.answers, s.student_code from csuq_responses r join students s on s.id = r.student_id',
                 'authenticated une respuestas con estudiantes');
select tap.lives('select csuq_open, require_usage from survey_settings', 'authenticated lee la configuración');
select tap.lives('update survey_settings set csuq_open = false where id = 1', 'authenticated cierra la encuesta');
select tap.eq(public.csuq_status()::text, 'false', 'tras cerrarla csuq_status = false');
select tap.lives('update survey_settings set csuq_open = true where id = 1', 'authenticated abre la encuesta');
select tap.denied(format('insert into csuq_responses (student_id, answers, usage_count) values (%L, %s, 1)',
                         'cccccccc-0000-4000-8000-000000000104', :'ok_answers'),
                  'authenticated no fabrica respuestas (solo vía RPC)');
select tap.denied('update csuq_responses set usage_count = 99', 'authenticated no modifica respuestas');
select tap.lives('delete from csuq_responses where student_id = ''cccccccc-0000-4000-8000-000000000102''',
                 'authenticated elimina una respuesta');
select tap.eq((select count(*)::text from csuq_responses), '1', 'queda una respuesta tras eliminar');
reset role;

-- Borrar al estudiante borra su respuesta (on delete cascade)
delete from students where id = 'cccccccc-0000-4000-8000-000000000101';
select tap.eq((select count(*)::text from csuq_responses), '0', 'eliminar al estudiante elimina su respuesta');

select set_config('request.jwt.claims', '', false);
update survey_settings set csuq_open = false, require_usage = true;
