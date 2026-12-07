import type { ScheduleSlot } from './schedule'

export interface Career {
  id: string
  name: string
}

/**
 * Asignatura: el admin le asigna carrera, laboratorio y horario.
 * El docente se asigna al crear/editar el docente (la asignatura
 * guarda la referencia). El estudiante solo elige asignatura y
 * todo lo demás se autocompleta desde aquí.
 */
export interface Subject {
  id: string
  name: string
  careerId: string | null
  laboratoryId: string | null
  teacherId: string | null
  schedule: ScheduleSlot[]
  /** PAO (nivel/semestre) en que se dicta; null si no se conoce. */
  level: number | null
  /** Paralelo (sección), p. ej. "1"; null si no se conoce. */
  parallel: string | null
  /** Estudiantes matriculados; null si no se conoce. */
  enrolled: number | null
}

/**
 * Etiqueta inequívoca de una asignatura: varias comparten nombre, así que
 * se añade PAO y paralelo cuando se conocen.
 *   «Fundamentos de Programación · PAO 1 · P1»
 */
export function subjectLabel(
  subject: Pick<Subject, 'name' | 'level' | 'parallel'> | null | undefined,
): string {
  if (!subject) return '—'
  const parts = [subject.name]
  if (subject.level !== null && subject.level !== undefined) parts.push(`PAO ${subject.level}`)
  const parallel = subject.parallel?.trim()
  if (parallel) parts.push(`P${parallel}`)
  return parts.join(' · ')
}

/** Matriculados válidos: entero ≥ 0, o null si no se informa. */
export function isValidEnrolled(value: number | null): boolean {
  return value === null || (Number.isInteger(value) && value >= 0)
}

export interface Teacher {
  id: string
  fullName: string
  email: string | null
}
