import type { Ports } from '../ports'
import type { CheckinMethod } from '@/domain/usageRecord'
import type { Student } from '@/domain/student'
import type { UsageRecord } from '@/domain/usageRecord'
import { normalizeStudentCode } from '@/domain/studentCode'
import { StudentNotFoundError } from '@/domain/errors'
import { checkInStudent, type CheckInDetails } from './checkInStudent'

export interface QuickCheckInInput extends CheckInDetails {
  /** 'manual' por defecto; el registro asistido usa 'assisted'. */
  checkinMethod?: CheckinMethod
  studentCode: string
}

export interface CheckInResult {
  student: Student
  record: UsageRecord
}

/**
 * Caso de uso: registro rápido.
 * El estudiante ya existe; ingresa su código y la asignatura.
 * El laboratorio y el docente se autocompletan desde la asignatura.
 */
export function makeQuickCheckIn(
  ports: Pick<Ports, 'students' | 'laboratories' | 'records' | 'catalog' | 'periods' | 'classNotes' | 'clock'>,
) {
  return async function quickCheckIn(input: QuickCheckInInput): Promise<CheckInResult> {
    const code = normalizeStudentCode(input.studentCode)

    const student = await ports.students.findByCode(code)
    if (!student) throw new StudentNotFoundError(code)

    const record = await checkInStudent(ports, student, input, { allowAdditionalLab: false,
      checkinMethod: input.checkinMethod,
    })
    return { student, record }
  }
}
