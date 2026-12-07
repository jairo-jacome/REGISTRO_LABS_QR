import type { Ports } from '../ports'
import type { CheckinMethod } from '@/domain/usageRecord'
import { normalizeStudentCode } from '@/domain/studentCode'
import { StudentNotFoundError } from '@/domain/errors'
import { checkInStudent, type CheckInDetails } from './checkInStudent'
import type { CheckInResult } from './quickCheckIn'

export interface RegisterAdditionalLabInput extends CheckInDetails {
  /** 'manual' por defecto; el registro asistido usa 'assisted'. */
  checkinMethod?: CheckinMethod
  studentCode: string
}

/**
 * Caso de uso: registrar otro laboratorio (materia adicional).
 * Permite que un estudiante con una sesión activa registre OTRA asignatura
 * cuyo laboratorio queda ocupado adicionalmente a su nombre.
 * La única restricción es que no esté ya dentro del mismo laboratorio.
 */
export function makeRegisterAdditionalLab(
  ports: Pick<Ports, 'students' | 'laboratories' | 'records' | 'catalog' | 'periods' | 'classNotes' | 'clock'>,
) {
  return async function registerAdditionalLab(
    input: RegisterAdditionalLabInput,
  ): Promise<CheckInResult> {
    const code = normalizeStudentCode(input.studentCode)

    const student = await ports.students.findByCode(code)
    if (!student) throw new StudentNotFoundError(code)

    const record = await checkInStudent(ports, student, input, { allowAdditionalLab: true,
      checkinMethod: input.checkinMethod,
    })
    return { student, record }
  }
}
