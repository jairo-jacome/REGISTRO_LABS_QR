#!/usr/bin/env node
/**
 * Genera la semilla SQL del catálogo de laboratorios de cómputo a partir de
 * supabase/seeds/catalogo_computo.json (transcripción del Excel del usuario).
 *
 *   node scripts/gen-catalogo.mjs   → supabase/seeds/catalogo_computo.sql
 *
 * Los identificadores de docentes y asignaturas son UUID deterministas
 * (md5 de una clave estable), de modo que volver a ejecutar la semilla no
 * duplica filas. Las decisiones tomadas sobre los datos están en DECISIONES.
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const seedsDir = path.join(root, 'supabase', 'seeds')
const catalog = JSON.parse(readFileSync(path.join(seedsDir, 'catalogo_computo.json'), 'utf8'))

export const PERIOD = { name: 'Septiembre 2026 - Febrero 2027', start: '2026-09-01', end: '2027-02-28' }
export const LOCATION = 'Facultad de Mecánica'

/**
 * Filas del Excel que NO se siembran. «Ingeniería de la Fiabilidad» aparece
 * dos veces (LC-MI y LC-IND2, mismo docente, horario y 20 estudiantes) y en
 * LC-MI choca con «Dibujo Asistido por Computadora» (lun y vie 07:00–09:00):
 * se siembra SOLO en LC-IND2, pendiente de confirmación del usuario.
 */
export const EXCLUDED = [
  {
    lab: 'LC-MI',
    materia: 'Ingeniería de la Fiabilidad',
    motivo:
      'Fila duplicada con LC-IND2 (mismo docente, horario y 20 estudiantes) que además choca con Dibujo Asistido por Computadora en LC-MI. Se siembra solo en LC-IND2: CONFIRMAR con el usuario.',
  },
]

const isExcluded = (s) => EXCLUDED.some((e) => e.lab === s.lab && e.materia === s.materia)

function uuidFrom(key) {
  const h = createHash('md5').update(key).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`
}

export const teacherId = (name) => uuidFrom(`registro-labs:docente:${name}`)
export const subjectKey = (s) => `${s.lab}|${s.materia}|${s.pao ?? ''}|${s.paralelo ?? ''}`
export const subjectId = (s) => uuidFrom(`registro-labs:asignatura:${subjectKey(s)}`)

export function seededSubjects() {
  return catalog.asignaturas.filter((s) => !isExcluded(s))
}

export function seededTeachers() {
  const names = new Set(seededSubjects().map((s) => s.docente))
  for (const t of catalog.docentes_sin_materia) names.add(t.docente)
  return [...names]
}

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const careerOf = (labCode) => catalog.laboratorios.find((l) => l.codigo === labCode).carrera_supuesta

function buildSql() {
  const subjects = seededSubjects()
  const teachers = seededTeachers()
  const keys = new Set(subjects.map(subjectKey))
  if (keys.size !== subjects.length) throw new Error('Claves de asignatura repetidas')

  const out = []
  out.push(`-- ============================================================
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
--   * CAPACIDAD: ${catalog.capacidad_provisional} puestos por laboratorio es un valor PROVISIONAL
--     (marcador). Ajustarlo en Administración → Laboratorios o con
--       update laboratories set capacity = <n> where code = 'LC-MI';
--   * CARRERA de cada asignatura = la carrera «supuesta» del laboratorio en
--     que se dicta (el Excel no indica la carrera de la asignatura).
--   * ${EXCLUDED.map((e) => `${e.materia} (${e.lab}): ${e.motivo}`).join('\n--   * ')}
--   * Asignaturas sin horario en el Excel se siembran con horario vacío: no
--     pueden abrir una sesión QR hasta que se les asigne horario.
--   * Los laboratorios antiguos (LAB-IC, LAB-RM, LAB-MET, LAB-TH) ya no se
--     siembran (si existen de una instalación anterior, no se borran).
-- ============================================================

-- ---------- Carreras ----------
insert into careers (name) values
${[...new Set(catalog.laboratorios.map((l) => l.carrera_supuesta))].map((c) => `  (${q(c)})`).join(',\n')}
on conflict (name) do nothing;

-- ---------- Período académico vigente ----------
-- Se crea activo solo si no hay otro período activo (índice único).
insert into academic_periods (name, start_date, end_date, is_active)
select ${q(PERIOD.name)}, date ${q(PERIOD.start)}, date ${q(PERIOD.end)},
       not exists (select 1 from academic_periods where is_active)
on conflict (name) do nothing;

-- ---------- Laboratorios de cómputo ----------
-- capacity = ${catalog.capacidad_provisional}: PROVISIONAL, confirmar con el usuario.
insert into laboratories (code, name, location, capacity) values
${catalog.laboratorios
  .map((l) => `  (${q(l.codigo)}, ${q(l.nombre)}, ${q(LOCATION)}, ${catalog.capacidad_provisional})`)
  .join(',\n')}
on conflict (code) do nothing;

-- ---------- Docentes ----------
insert into teachers (id, full_name) values
${teachers.map((t) => `  (${q(teacherId(t))}, ${q(t)})`).join(',\n')}
on conflict (id) do nothing;
-- Docentes sin asignatura en el Excel: ${catalog.docentes_sin_materia.map((t) => `${t.docente} (${t.lab})`).join(', ')}.

-- ---------- Asignaturas ----------
-- carrera = carrera supuesta del laboratorio (ver encabezado)
insert into subjects (id, name, career_id, laboratory_id, teacher_id, level, parallel, enrolled, schedule)
select v.id::uuid, v.name, c.id, l.id, v.teacher_id::uuid, v.level::int, v.parallel, v.enrolled::int, v.schedule::jsonb
from (values
`)
  const rows = subjects.map((s) => {
    const note = s.nota ? `  -- ${s.nota}\n` : ''
    return `${note}  (${q(subjectId(s))}, ${q(s.materia)}, ${q(s.lab)}, ${q(careerOf(s.lab))}, ${q(teacherId(s.docente))}, ${s.pao ?? 'null'}, ${q(s.paralelo)}, ${s.matriculados}, ${q(JSON.stringify(s.horario))})`
  })
  out.push(rows.join(',\n'))
  out.push(`
) as v(id, name, lab_code, career, teacher_id, level, parallel, enrolled, schedule)
join laboratories l on l.code = v.lab_code
join careers c on c.name = v.career
on conflict (id) do nothing;
`)
  return out.join('')
}

/**
 * Nombres FICTICIOS para el modo demo: el bundle demo puede publicarse, así
 * que no lleva los nombres reales de los docentes.
 */
const FICTITIOUS_TEACHERS = [
  'Ing. Andrea Cárdenas', 'Ing. Bruno Salinas', 'Ing. Carla Montalvo', 'Ing. Darío Villacís',
  'Ing. Elena Proaño', 'Ing. Fabián Ordóñez', 'Ing. Gloria Tapia', 'Ing. Hugo Arcos',
  'Ing. Inés Paredes', 'Ing. Julio Bermeo', 'Ing. Karina Espín', 'Ing. Luis Montero',
  'Ing. Mónica Rosero', 'Ing. Néstor Zambrano', 'Ing. Olga Chicaiza', 'Ing. Pablo Recalde',
  'Ing. Rocío Andino', 'Ing. Sergio Quishpe',
]

function buildDemoTs() {
  const teachers = seededTeachers()
  if (teachers.length > FICTITIOUS_TEACHERS.length) throw new Error('Faltan nombres ficticios')
  const fake = (real) => `${FICTITIOUS_TEACHERS[teachers.indexOf(real)]} (demo)`
  const labs = catalog.laboratorios.map((l) => ({ code: l.codigo, name: l.nombre, career: l.carrera_supuesta }))
  const subjects = seededSubjects().map((s) => ({
    lab: s.lab,
    name: s.materia,
    level: s.pao ?? null,
    parallel: s.paralelo ?? null,
    enrolled: s.matriculados,
    teacher: fake(s.docente),
    schedule: s.horario,
  }))
  const extraTeachers = catalog.docentes_sin_materia.map((t) => fake(t.docente))
  return `/**
 * GENERADO por scripts/gen-catalogo.mjs desde supabase/seeds/catalogo_computo.json.
 * No editar a mano. Mismos laboratorios, asignaturas, PAO, paralelos,
 * matriculados y horarios que la semilla real, pero con nombres de docentes
 * FICTICIOS (el bundle del modo demo puede ser público).
 */
import type { ScheduleSlot } from '@/domain/schedule'

export interface DemoCatalogSubject {
  lab: string
  name: string
  level: number | null
  parallel: string | null
  enrolled: number
  teacher: string
  schedule: ScheduleSlot[]
}

export const DEMO_CAPACITY = ${catalog.capacidad_provisional}

export const DEMO_LABS: { code: string; name: string; career: string }[] = ${JSON.stringify(labs, null, 2)}

export const DEMO_SUBJECTS: DemoCatalogSubject[] = ${JSON.stringify(subjects, null, 2)}

/** Docentes sin asignatura (ficticios). */
export const DEMO_EXTRA_TEACHERS: string[] = ${JSON.stringify(extraTeachers)}
`
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(path.join(root, 'src', 'infrastructure', 'memory', 'demoCatalog.ts'), buildDemoTs())
  const sql = buildSql()
  writeFileSync(path.join(seedsDir, 'catalogo_computo.sql'), sql)
  console.log(
    `catalogo_computo.sql: ${catalog.laboratorios.length} laboratorios, ${seededTeachers().length} docentes, ${seededSubjects().length} asignaturas (${EXCLUDED.length} fila excluida)`,
  )
}
