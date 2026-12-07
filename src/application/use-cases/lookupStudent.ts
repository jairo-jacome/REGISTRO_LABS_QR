import type { Ports } from '../ports'
import type { Student } from '@/domain/student'
import { normalizeStudentCode } from '@/domain/studentCode'
import { StudentNotFoundError } from '@/domain/errors'

export interface StudentLookup {
  student: Student
  /** Asignaturas en las que el estudiante se ha registrado alguna vez. */
  enrolledSubjectIds: string[]
}

/**
 * Caso de uso: identificar a un estudiante por su código.
 * Se usa en el registro rápido: «Bienvenido, {nombre}» + lista de
 * SUS asignaturas para que escoja en cuál registrarse.
 */
export function makeLookupStudent(ports: Pick<Ports, 'students' | 'records'>) {
  return async function lookupStudent(studentCode: string): Promise<StudentLookup> {
    const code = normalizeStudentCode(studentCode)

    const student = await ports.students.findByCode(code)
    if (!student) throw new StudentNotFoundError(code)

    const enrolledSubjectIds = await ports.records.listSubjectIdsByStudent(student.id)
    return { student, enrolledSubjectIds }
  }
}
