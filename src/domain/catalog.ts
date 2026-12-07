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
}

export interface Teacher {
  id: string
  fullName: string
  email: string | null
}
