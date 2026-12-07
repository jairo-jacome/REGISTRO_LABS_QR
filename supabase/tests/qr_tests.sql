-- ============================================================
-- Pruebas del módulo QR dinámico (se ejecuta como superusuario y cambia
-- de rol con SET ROLE para las pruebas por rol).
-- Tiempo controlado: se usan las funciones *_at(p_now) internas.
-- T0 = lunes 2026-12-07 10:00 hora de Ecuador (UTC-5).
-- ============================================================
\set ON_ERROR_STOP 1
set client_min_messages = notice;

-- ---------- Datos de prueba ----------
delete from scan_attempts;
delete from usage_records;
delete from qr_sessions;
delete from class_notes;
delete from students;
delete from subjects;
update academic_periods set is_active = false;

insert into academic_periods (id, name, start_date, end_date, is_active) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Prueba QR 2026', '2026-09-01', '2027-02-28', true)
on conflict (id) do update set is_active = true;

insert into careers (id, name) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'Carrera de prueba QR')
on conflict (id) do nothing;

insert into laboratories (id, code, name, capacity, is_active) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'QR-L1', 'Lab QR 1', 2, true),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', 'QR-L2', 'Lab QR 2', 40, true),
  ('aaaaaaaa-0000-4000-8000-0000000000a3', 'QR-L3', 'Lab QR 3', 40, true)
on conflict (id) do update set capacity = excluded.capacity, is_active = true;

insert into subjects (id, name, career_id, laboratory_id, schedule) values
  ('aaaaaaaa-0000-4000-8000-0000000000b1', 'Metrología QR', 'aaaaaaaa-0000-4000-8000-0000000000c1',
   'aaaaaaaa-0000-4000-8000-0000000000a1', '[{"day":1,"startTime":"09:00","endTime":"12:00"}]'),
  ('aaaaaaaa-0000-4000-8000-0000000000b2', 'Hidráulica QR (mismo lab)', 'aaaaaaaa-0000-4000-8000-0000000000c1',
   'aaaaaaaa-0000-4000-8000-0000000000a1', '[{"day":1,"startTime":"09:00","endTime":"12:00"}]'),
  ('aaaaaaaa-0000-4000-8000-0000000000b3', 'Suspendida QR', 'aaaaaaaa-0000-4000-8000-0000000000c1',
   'aaaaaaaa-0000-4000-8000-0000000000a3', '[{"day":1,"startTime":"09:00","endTime":"12:00"}]'),
  ('aaaaaaaa-0000-4000-8000-0000000000b4', 'Siempre en clase', 'aaaaaaaa-0000-4000-8000-0000000000c1',
   'aaaaaaaa-0000-4000-8000-0000000000a2',
   '[{"day":0,"startTime":"00:00","endTime":"24:00"},{"day":1,"startTime":"00:00","endTime":"24:00"},
     {"day":2,"startTime":"00:00","endTime":"24:00"},{"day":3,"startTime":"00:00","endTime":"24:00"},
     {"day":4,"startTime":"00:00","endTime":"24:00"},{"day":5,"startTime":"00:00","endTime":"24:00"},
     {"day":6,"startTime":"00:00","endTime":"24:00"}]');

update subjects set level = 1, parallel = '1', enrolled = 27 where id = 'aaaaaaaa-0000-4000-8000-0000000000b1';

-- ---------- 0. Columnas PAO / paralelo / matriculados ----------
select tap.fails('update subjects set enrolled = -1', '23514', 'matriculados negativos rechazados (check)');
select tap.fails('update subjects set level = 0', '23514', 'PAO 0 rechazado (check)');
select tap.lives('update subjects set parallel = null, level = null, enrolled = null where id = ''aaaaaaaa-0000-4000-8000-0000000000b2''',
                 'PAO, paralelo y matriculados admiten null');

insert into class_notes (subject_id, date, type, note) values
  ('aaaaaaaa-0000-4000-8000-0000000000b3', '2026-12-07', 'cancelled', 'Feriado');

insert into students (id, student_code, first_name, last_name, career_id) values
  ('aaaaaaaa-0000-4000-8000-000000000101', '8677', 'Ana', 'Pérez', 'aaaaaaaa-0000-4000-8000-0000000000c1'),
  ('aaaaaaaa-0000-4000-8000-000000000102', '9001', 'Luis', 'Mora', 'aaaaaaaa-0000-4000-8000-0000000000c1'),
  ('aaaaaaaa-0000-4000-8000-000000000103', '9002', 'Eva', 'Ríos', 'aaaaaaaa-0000-4000-8000-0000000000c1');

\set t0 '''2026-12-07 10:00:00-05'''
\set s1 '''aaaaaaaa-0000-4000-8000-0000000000b1'''
\set uid '''aaaaaaaa-0000-4000-8000-00000000ffff'''

-- ---------- 1. Vector dorado (mismo que tests/domain/qrToken.test.ts) ----------
select tap.eq(
  qr_sign(decode('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', 'hex'),
          '11111111-2222-4333-8444-555555555555', 58123456),
  '32b3829aac487819',
  'firma SQL (pgcrypto) = vector dorado de TypeScript');

-- ---------- 2. Franja de clase ----------
select tap.eq(qr_class_slot_end((select schedule from subjects where id = :s1), :t0)::text,
              ('2026-12-07 12:00:00-05'::timestamptz)::text, 'fin de franja = 12:00 hora local');
select tap.ok(qr_class_slot_end((select schedule from subjects where id = :s1), '2026-12-07 08:40:00-05') is null,
              'sin clase 20 min antes del inicio');
select tap.ok(qr_class_slot_end((select schedule from subjects where id = :s1), '2026-12-07 08:46:00-05') is not null,
              'tolerancia de 15 min antes del inicio');
select tap.ok(qr_class_slot_end((select schedule from subjects where id = :s1), '2026-12-08 10:00:00-05') is null,
              'sin clase el martes');
select tap.eq(qr_class_slot_end('[{"day":2,"startTime":"17:00","endTime":"19:00"}]', '2026-12-08 18:59:00-05')::text,
              ('2026-12-08 19:00:00-05'::timestamptz)::text, 'clase de 17:00–19:00 en curso a las 18:59 (fin 19:00)');
select tap.ok(qr_class_slot_end('[{"day":2,"startTime":"17:00","endTime":"19:00"}]', '2026-12-08 19:00:00-05') is null,
              'a las 19:00 la clase de 17:00–19:00 ya terminó');

-- ---------- 3. Apertura de sesión ----------
select (qr_open_session_at(:s1, 30, :t0, :uid) ->> 'id') as sess \gset
select tap.eq((select rotation_seconds::text from qr_sessions where id = :'sess'), '30', 'sesión abierta con rotación 30 s');
select tap.eq((select closes_at::text from qr_sessions where id = :'sess'),
              ('2026-12-07 12:00:00-05'::timestamptz)::text, 'closes_at = fin de la franja');
select tap.eq((select octet_length(secret)::text from qr_sessions where id = :'sess'), '32', 'secreto de 32 bytes');
select tap.eq((select opened_by::text from qr_sessions where id = :'sess'), 'aaaaaaaa-0000-4000-8000-00000000ffff', 'opened_by registrado');
select tap.ok(not (qr_session_json(:'sess') ? 'secret'), 'la vista JSON de la sesión no incluye el secreto');
select tap.throws(format('select qr_open_session_at(%L, 30, %L, null)', 'aaaaaaaa-0000-4000-8000-0000000000b1', '2026-12-07 10:00:00-05'),
                  'QR_SESSION_ALREADY_OPEN', 'una sola sesión abierta por asignatura');
select tap.throws(format('select qr_open_session_at(%L, 5, %L, null)', 'aaaaaaaa-0000-4000-8000-0000000000b2', '2026-12-07 10:00:00-05'),
                  'INVALID_ROTATION_SECONDS', 'rotación fuera de 10..120 rechazada');
select tap.throws(format('select qr_open_session_at(%L, 30, %L, null)', 'aaaaaaaa-0000-4000-8000-0000000000b2', '2026-12-07 15:00:00-05'),
                  'OUTSIDE_CLASS_HOURS', 'no se abre fuera de hora de clase');
select tap.throws(format('select qr_open_session_at(%L, 30, %L, null)', 'aaaaaaaa-0000-4000-8000-0000000000b3', '2026-12-07 10:00:00-05'),
                  'CLASS_CANCELLED', 'no se abre si la clase fue suspendida');

-- ---------- 4. Token actual ----------
select (qr_current_token_at(:'sess', :t0) ->> 'token') as tok0,
       (qr_current_token_at(:'sess', :t0) ->> 'step')::bigint as step0 \gset
select tap.ok(:'tok0' ~ '^v1\.[0-9a-f-]{36}\.[0-9]+\.[0-9a-f]{16}$', 'formato v1.<uuid>.<step>.<sig>');
select tap.eq(:'step0', floor(extract(epoch from :t0::timestamptz) / 30)::bigint::text, 'step = floor(epoch / rotación)');
select tap.eq((qr_current_token_at(:'sess', :t0::timestamptz + interval '29 seconds') ->> 'token'), :'tok0',
              'el token no cambia dentro del mismo paso');
select tap.ok((qr_current_token_at(:'sess', :t0::timestamptz + interval '30 seconds') ->> 'token') <> :'tok0',
              'el token rota al cambiar de paso');

-- ---------- 5. Escaneo válido ----------
select qr_check_in_at(:'tok0', '8677', null, null, null, :t0::timestamptz + interval '5 seconds') as r \gset
select tap.eq((:'r'::jsonb ->> 'code'), 'valid', 'token vigente → valid');
select tap.eq((:'r'::jsonb ->> 'token_age_seconds'), '5', 'edad del token = 5 s');
select tap.eq((:'r'::jsonb #>> '{check_in,laboratory_name}'), 'Lab QR 1', 'laboratorio derivado de la sesión');
select tap.eq((:'r'::jsonb #>> '{check_in,subject_level}') || '/' || (:'r'::jsonb #>> '{check_in,subject_parallel}'), '1/1',
              'la respuesta incluye PAO y paralelo de la asignatura');
select tap.eq((select checkin_method from usage_records where student_id = 'aaaaaaaa-0000-4000-8000-000000000101'),
              'qr', 'registro con checkin_method = qr');
select tap.eq((select qr_session_id::text from usage_records where student_id = 'aaaaaaaa-0000-4000-8000-000000000101'),
              :'sess', 'registro enlazado a la sesión QR');
select tap.eq((select string_agg(result || '/' || token_age_seconds, ',') from scan_attempts),
              'valid/5', 'intento registrado como valid con su edad');

-- ---------- 6. Replay por el mismo estudiante ----------
select tap.eq(qr_check_in_at(:'tok0', '8677', null, null, null, :t0::timestamptz + interval '10 seconds') ->> 'code',
              'duplicate', 'replay del mismo estudiante → duplicate');
select tap.eq((select string_agg(result || '/' || detail, ',') from scan_attempts where result <> 'valid'),
              'duplicate/ALREADY_REGISTERED_IN_SESSION', 'intento duplicate registrado');

-- ---------- 7. Gracia del paso anterior ----------
select tap.eq(qr_check_in_at(:'tok0', '9001', null, null, null, :t0::timestamptz + interval '35 seconds') ->> 'code',
              'valid', 'token del paso anterior (35 s) → aceptado por gracia');

-- ---------- 8. Token expirado ----------
select qr_check_in_at(:'tok0', '9002', null, null, null, :t0::timestamptz + interval '65 seconds') as r \gset
select tap.eq(:'r'::jsonb ->> 'code', 'expired', 'token de hace 2 pasos (65 s) → expired');
select tap.eq((select string_agg(result || '/' || token_age_seconds, ',') from scan_attempts where result = 'expired'),
              'expired/65', 'intento expired registrado con edad 65 s');
select tap.ok(not exists (select 1 from usage_records where student_id = 'aaaaaaaa-0000-4000-8000-000000000103'),
              'expired no crea registro de uso');

-- ---------- 9. Firma falsificada / paso futuro / malformado / sesión desconocida ----------
select tap.eq(qr_check_in_at(regexp_replace(:'tok0', '[0-9a-f]{16}$', '0000000000000000'), '9002', null, null, null,
                             :t0::timestamptz + interval '5 seconds') ->> 'code',
              'invalid', 'firma falsificada → invalid');
select tap.eq((select string_agg(coalesce(session_id::text, 'null') || '/' || detail, ',') from scan_attempts where detail = 'BAD_SIGNATURE'),
              :'sess' || '/BAD_SIGNATURE', 'intento con firma falsa registrado con su sesión');
select tap.eq(qr_check_in_at('v1.' || :'sess' || '.' || (:step0 + 5) || '.'
                             || qr_sign((select secret from qr_sessions where id = :'sess'), :'sess', :step0 + 5),
                             '9002', null, null, null, :t0::timestamptz + interval '5 seconds') ->> 'code',
              'invalid', 'token bien firmado pero de un paso futuro → invalid');
select tap.eq(qr_check_in_at('hola', '9002', null, null, null, :t0) ->> 'code', 'invalid', 'token malformado → invalid');
select tap.eq((select string_agg(coalesce(session_id::text, 'null') || '/' || detail, ',') from scan_attempts where detail = 'MALFORMED_TOKEN'),
              'null/MALFORMED_TOKEN', 'intento malformado registrado sin sesión');
select tap.eq(qr_check_in_at('v1.' || gen_random_uuid() || '.1.0123456789abcdef', '9002', null, null, null, :t0) ->> 'code',
              'invalid', 'sesión inexistente → invalid');
select tap.ok((qr_check_in_at(regexp_replace(:'tok0', '[0-9a-f]{16}$', '0000000000000000'), '9002', null, null, null, :t0)
               ->> 'reason') is null, 'a anon no se le revela el motivo técnico de un token inválido');

-- ---------- 10. Código de estudiante y primer registro ----------
select tap.eq(qr_check_in_at(:'tok0', 'abc', null, null, null, :t0) ->> 'reason',
              'INVALID_STUDENT_CODE', 'código no numérico → rule_rejected');
select qr_check_in_at(:'tok0', '7777', null, null, null, :t0) as r \gset
select tap.eq((:'r'::jsonb ->> 'code') || '/' || (:'r'::jsonb ->> 'reason'), 'rule_rejected/STUDENT_NOT_REGISTERED',
              'estudiante nuevo sin datos → pide registro');

-- ---------- 11. Capacidad + atomicidad del primer registro ----------
-- Lab QR 1 tiene capacidad 2 y ya están Ana y Luis
select qr_check_in_at(:'tok0', '7777', 'Nuevo', 'Estudiante', 'aaaaaaaa-0000-4000-8000-0000000000c1', :t0) as r \gset
select tap.eq((:'r'::jsonb ->> 'code') || '/' || (:'r'::jsonb ->> 'reason'), 'rule_rejected/LAB_FULL',
              'laboratorio lleno → rule_rejected LAB_FULL');
select tap.ok(not exists (select 1 from students where student_code = '7777'),
              'ATOMICIDAD: la ficha del estudiante nuevo NO queda creada si el ingreso falla');
select tap.ok((select bool_and(student_id is null) and count(*) = 1 from scan_attempts where detail = 'LAB_FULL'),
              'el intento fallido no referencia a un estudiante inexistente');
select tap.eq(qr_check_in_at(:'tok0', '7777', 'Nuevo', 'Estudiante', gen_random_uuid(), :t0) ->> 'reason',
              'INVALID_CAREER', 'carrera inexistente → rule_rejected, sin excepción');

update laboratories set capacity = 3 where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
select qr_check_in_at(:'tok0', '7777', ' Nuevo ', 'Estudiante', 'aaaaaaaa-0000-4000-8000-0000000000c1', :t0) as r \gset
select tap.eq(:'r'::jsonb ->> 'code', 'valid', 'primer registro con datos → valid');
select tap.eq(:'r'::jsonb #>> '{check_in,first_time}', 'true', 'respuesta indica primer registro');
select tap.eq((select first_name || '|' || career_id from students where student_code = '7777'),
              'Nuevo|aaaaaaaa-0000-4000-8000-0000000000c1', 'ficha creada junto con el ingreso (nombres sin espacios)');
update laboratories set capacity = 40 where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';

-- ---------- 12. Reglas: período activo y laboratorio activo ----------
update academic_periods set is_active = false;
select tap.eq(qr_check_in_at(:'tok0', '9002', null, null, null, :t0) ->> 'reason', 'NO_ACTIVE_PERIOD',
              'sin período activo → rule_rejected');
update academic_periods set is_active = true where id = 'aaaaaaaa-0000-4000-8000-000000000001';
update laboratories set is_active = false where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
select tap.eq(qr_check_in_at(:'tok0', '9002', null, null, null, :t0) ->> 'reason', 'LAB_INACTIVE',
              'laboratorio cerrado → rule_rejected');
update laboratories set is_active = true where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';

-- ---------- 13. Sesión activa única por estudiante+laboratorio ----------
select (qr_open_session_at('aaaaaaaa-0000-4000-8000-0000000000b2', 30, :t0, null) ->> 'id') as sess2 \gset
select tap.eq(qr_check_in_at(qr_current_token_at(:'sess2', :t0) ->> 'token', '8677', null, null, null, :t0) ->> 'code',
              'duplicate', 'misma persona ya activa en el laboratorio (otra sesión QR) → duplicate');
select tap.eq((select string_agg(result || '/' || detail, ',') from scan_attempts where session_id = :'sess2'),
              'duplicate/ALREADY_IN_LAB', 'detalle ALREADY_IN_LAB');

-- ---------- 14. Sesión cerrada / franja terminada ----------
select tap.eq(qr_check_in_at('v1.' || :'sess' || '.' || floor(extract(epoch from '2026-12-07 12:00:05-05'::timestamptz) / 30)::bigint
                             || '.' || qr_sign((select secret from qr_sessions where id = :'sess'), :'sess',
                                                floor(extract(epoch from '2026-12-07 12:00:05-05'::timestamptz) / 30)::bigint),
                             '9002', null, null, null, '2026-12-07 12:00:05-05') ->> 'code',
              'session_closed', 'después del fin de la franja → session_closed');
select tap.eq((qr_current_token_at(:'sess', '2026-12-07 12:00:05-05') ->> 'closed'), 'true',
              'sin token después del fin de la franja');
update qr_sessions set closed_at = :t0::timestamptz + interval '1 minute' where id = :'sess2';
select tap.eq(qr_check_in_at(qr_current_token_at(:'sess', :t0) ->> 'token', '9002', null, null, null, :t0) ->> 'code',
              'valid', 'control: Eva puede ingresar en la sesión abierta');
select tap.eq(qr_check_in_at(regexp_replace(qr_current_token_at(:'sess2', :t0) ->> 'token', 'x', 'x'), '9001', null, null, null,
                             :t0::timestamptz + interval '2 minutes') ->> 'code',
              'invalid', 'sesión cerrada no emite token (token nulo → invalid)');
select tap.eq(qr_check_in_at('v1.' || :'sess2' || '.' || :step0 || '.'
                             || qr_sign((select secret from qr_sessions where id = :'sess2'), :'sess2', :step0),
                             '9001', null, null, null, :t0::timestamptz + interval '2 minutes') ->> 'code',
              'session_closed', 'token firmado de una sesión cerrada manualmente → session_closed');

-- ---------- 15. Siempre queda el intento registrado ----------
select tap.ok((select count(*) from scan_attempts) >= 20, 'todos los intentos quedaron en scan_attempts');
select tap.eq((select count(*)::text from scan_attempts where result = 'valid'),
              (select count(*)::text from usage_records where checkin_method = 'qr'),
              'cada intento valid corresponde a exactamente un registro QR');

-- ---------- 16. Cierre automático marca checkout_source = auto ----------
select tap.eq(close_expired_sessions_at('2026-12-07 12:30:00-05')::text, '4', 'cierra las 4 sesiones de la clase de 09:00-12:00');
select tap.eq((select string_agg(distinct checkout_source, ',') from usage_records where check_out_at is not null),
              'auto', 'checkout_source = auto');
select tap.eq((select string_agg(distinct check_out_at::text, ',') from usage_records where check_out_at is not null),
              ('2026-12-07 12:00:00-05'::timestamptz)::text, 'hora de salida = fin de la franja');
select tap.ok((select closed_at is not null from qr_sessions where id = :'sess'), 'la sesión QR vencida queda cerrada');

-- ---------- 17. El vector dorado también pasa por qr_check_in_at ----------
insert into qr_sessions (id, subject_id, laboratory_id, secret, rotation_seconds, opened_at, closes_at)
values ('11111111-2222-4333-8444-555555555555', 'aaaaaaaa-0000-4000-8000-0000000000b4',
        'aaaaaaaa-0000-4000-8000-0000000000a2',
        decode('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', 'hex'), 30,
        to_timestamp(58123456::bigint * 30) - interval '1 hour', to_timestamp(58123456::bigint * 30) + interval '1 hour');
select tap.ok(qr_check_in_at('v1.11111111-2222-4333-8444-555555555555.58123456.32b3829aac487819', '9001', null, null, null,
                             to_timestamp(58123456::bigint * 30 + 3)) ->> 'code' <> 'invalid',
              'el token dorado generado en TypeScript es aceptado por la firma SQL');
delete from scan_attempts where session_id = '11111111-2222-4333-8444-555555555555';
delete from usage_records where qr_session_id = '11111111-2222-4333-8444-555555555555';
delete from qr_sessions where id = '11111111-2222-4333-8444-555555555555';

-- ============================================================
-- 18. Pruebas por rol a través de las RPC públicas (con now() real)
-- ============================================================
\set auth_claims '''{"role":"authenticated","sub":"aaaaaaaa-0000-4000-8000-00000000ffff"}'''
\set anon_claims '''{"role":"anon"}'''

-- anon NO puede usar las funciones de administración ni las internas
select set_config('request.jwt.claims', :anon_claims, false);
set role anon;
select tap.denied(format('select qr_open_session(%L, 30)', 'aaaaaaaa-0000-4000-8000-0000000000b4'), 'anon no puede abrir sesiones QR');
select tap.denied(format('select qr_current_token(%L)', :'sess'), 'anon no puede pedir el token actual');
select tap.denied(format('select qr_close_session(%L)', :'sess'), 'anon no puede cerrar sesiones');
select tap.denied(format('select qr_check_in_at(%L, %L, null, null, null, now())', :'tok0', '8677'), 'anon no puede llamar al núcleo con p_now');
select tap.denied(format('select qr_open_session_at(%L, 30, now(), null)', 'aaaaaaaa-0000-4000-8000-0000000000b4'), 'anon no puede llamar qr_open_session_at');
select tap.denied(format('select qr_current_token_at(%L, now())', :'sess'), 'anon no puede llamar qr_current_token_at');
select tap.denied('select qr_sign(''\x00''::bytea, gen_random_uuid(), 1)', 'anon no puede usar qr_sign');
select tap.denied('select close_expired_sessions()', 'anon no puede ejecutar el cierre automático');
select tap.lives('select qr_check_in(''hola'', ''8677'')', 'anon SÍ puede llamar qr_check_in');
reset role;

-- authenticated abre una sesión real y obtiene el token
select set_config('request.jwt.claims', :auth_claims, false);
set role authenticated;
select (qr_open_session('aaaaaaaa-0000-4000-8000-0000000000b4', 10) ->> 'id') as live_sess \gset
select (qr_current_token(:'live_sess') ->> 'token') as live_tok \gset
select tap.ok(:'live_tok' like 'v1.' || :'live_sess' || '.%', 'authenticated obtiene el token de su sesión');
select tap.denied(format('select qr_check_in_at(%L, %L, null, null, null, now())', :'live_tok', '8677'),
                  'authenticated tampoco puede llamar al núcleo con p_now');
select tap.lives('select close_expired_sessions()', 'authenticated puede ejecutar el cierre automático');
reset role;

-- anon escanea con el teléfono
select set_config('request.jwt.claims', :anon_claims, false);
set role anon;
select qr_check_in(:'live_tok', '9001') as r \gset
reset role;
select tap.eq(:'r'::jsonb ->> 'code', 'valid', 'anon registra su ingreso con un token vigente (now real)');
select tap.ok(exists (select 1 from scan_attempts where session_id = :'live_sess' and result = 'valid'),
              'el intento de anon quedó registrado');
select tap.eq((select opened_by::text from qr_sessions where id = :'live_sess'),
              'aaaaaaaa-0000-4000-8000-00000000ffff', 'opened_by = auth.uid() del técnico');

select set_config('request.jwt.claims', :auth_claims, false);
set role authenticated;
select tap.lives(format('select qr_close_session(%L)', :'live_sess'), 'authenticated cierra la sesión');
reset role;
select tap.ok((select closed_at is not null from qr_sessions where id = :'live_sess'), 'sesión cerrada');
select set_config('request.jwt.claims', '', false);
