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
