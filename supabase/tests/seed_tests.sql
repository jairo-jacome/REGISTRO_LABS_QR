-- ============================================================
-- Pruebas de la semilla del catálogo de cómputo (seeds/catalogo_computo.sql).
-- Se ejecuta ANTES de qr_tests.sql (que borra asignaturas para sus datos).
-- ============================================================
\set ON_ERROR_STOP 1

create temp view seed_counts as
select (select count(*) from laboratories) as labs,
       (select count(*) from teachers) as teachers,
       (select count(*) from subjects) as subjects,
       (select count(*) from careers) as careers,
       (select count(*) from academic_periods) as periods;

select tap.eq((select labs::text from seed_counts), '6', 'se siembran exactamente 6 laboratorios');
select tap.eq((select string_agg(code, ',' order by code) from laboratories),
              'LC-AUT,LC-IND1,LC-IND2,LC-MEC1,LC-MEC2,LC-MI', 'códigos de los laboratorios de cómputo');
select tap.ok(not exists (select 1 from laboratories where code in ('LAB-IC', 'LAB-RM', 'LAB-MET', 'LAB-TH')),
              'los 4 laboratorios antiguos ya no se siembran');
select tap.ok((select bool_and(capacity = 45 and location = 'Facultad de Mecánica' and is_active) from laboratories),
              'capacidad provisional 45, ubicación Facultad de Mecánica, activos');
select tap.eq((select subjects::text from seed_counts), '28', '28 asignaturas (29 filas del Excel menos 1 duplicada)');
select tap.eq((select teachers::text from seed_counts), '17', '17 docentes');
select tap.eq((select count(*)::text from teachers t where not exists (select 1 from subjects s where s.teacher_id = t.id)),
              '2', '2 docentes sin asignatura');
select tap.eq((select careers::text from seed_counts), '4', '4 carreras');
select tap.eq((select sum(enrolled)::text from subjects), '656', 'suma de matriculados = 656');
select tap.eq((select string_agg(l.code, ',') from subjects s join laboratories l on l.id = s.laboratory_id
               where s.name = 'Ingeniería de la Fiabilidad'),
              'LC-IND2', '«Ingeniería de la Fiabilidad» solo en LC-IND2');
select tap.eq((select count(*)::text from subjects where schedule = '[]'::jsonb), '3', '3 asignaturas sin horario');
select tap.eq((select count(*)::text from subjects where level is null), '6', '6 asignaturas sin PAO');
select tap.ok((select bool_and(c.name = case l.code
                 when 'LC-MI' then 'Ingeniería en Mantenimiento Industrial'
                 when 'LC-AUT' then 'Ingeniería Automotriz'
                 when 'LC-MEC1' then 'Ingeniería Mecánica' when 'LC-MEC2' then 'Ingeniería Mecánica'
                 else 'Ingeniería Industrial' end)
               from subjects s join laboratories l on l.id = s.laboratory_id join careers c on c.id = s.career_id),
              'carrera de cada asignatura = carrera supuesta de su laboratorio');
select tap.ok((select count(*) = 28 from subjects where teacher_id is not null), 'todas las asignaturas tienen docente');
select tap.ok(exists (select 1 from subjects s, jsonb_array_elements(s.schedule) e
                      where s.name = 'Programación' and s.parallel = '1' and e ->> 'endTime' = '19:00'),
              'Programación PAO 2 P1 termina a las 19:00');
select tap.eq((select count(*)::text from subjects s, jsonb_array_elements(s.schedule) e
               where (e ->> 'startTime') < '07:00' or (e ->> 'endTime') > '20:00'), '0',
              'todas las franjas dentro de 07:00–20:00');

-- Ninguna pareja de asignaturas se solapa en el mismo laboratorio
select tap.eq((
  select count(*)::text
  from subjects a
  join subjects b on a.laboratory_id = b.laboratory_id and a.id < b.id
  cross join lateral jsonb_array_elements(a.schedule) ea
  cross join lateral jsonb_array_elements(b.schedule) eb
  where (ea ->> 'day') = (eb ->> 'day')
    and (ea ->> 'startTime') < (eb ->> 'endTime')
    and (eb ->> 'startTime') < (ea ->> 'endTime')), '0',
  'ninguna asignatura sembrada se solapa con otra en el mismo laboratorio');

-- Período vigente
select tap.eq((select name || '|' || start_date || '|' || end_date from academic_periods where is_active),
              'Septiembre 2026 - Febrero 2027|2026-09-01|2027-02-28', 'período activo Septiembre 2026 - Febrero 2027');
select tap.ok((select date '2026-12-07' between start_date and end_date from academic_periods where is_active),
              'el período activo contiene el 7 de diciembre de 2026');

-- Re-ejecución: no duplica ni pisa ediciones
update laboratories set capacity = 30 where code = 'LC-MI';
create temp table seed_before as select * from seed_counts;
\ir ../seeds/catalogo_computo.sql
select tap.ok((select row(b.*) = row(a.*) from seed_before b, seed_counts a), 're-ejecutar la semilla no duplica filas');
select tap.eq((select capacity::text from laboratories where code = 'LC-MI'), '30',
              're-ejecutar la semilla no sobrescribe la capacidad editada');
update laboratories set capacity = 45 where code = 'LC-MI';
select tap.eq((select count(*)::text from academic_periods where is_active), '1', 'sigue habiendo un solo período activo');
