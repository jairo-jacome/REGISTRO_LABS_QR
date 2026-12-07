import type { Ports } from '../ports'
import type { CheckinMethod } from '@/domain/usageRecord'
import { normalizeStudentCode } from '@/domain/studentCode'
import { StudentAlreadyExistsError } from '@/domain/errors'
import { checkInStudent, type CheckInDetails } from './checkInStudent'
import type { CheckInResult } from './quickCheckIn'

export interface RegisterFirstTimeInput extends CheckInDetails {
  /** 'manual' por defecto; el registro asistido usa 'assisted'. */
  checkinMethod?: CheckinMethod
  studentCode: string
  firstName: string
  lastName: string
  careerId?: string | null
}

/**
 * Caso de uso: registro de primera vez.
 * Crea la ficha del estudiante (código, nombres, apellidos, carrera) y
 * registra su primer ingreso en una sola operación.
 */
export function makeRegisterFirstTime(
  ports: Pick<Ports, 'students' | 'laboratories' | 'records' | 'catalog' | 'periods' | 'classNotes' | 'clock'>,
) {
  return async function registerFirstTime(input: RegisterFirstTimeInput): Promise<CheckInResult> {
    const code = normalizeStudentCode(input.studentCode)

    const existing = await ports.students.findByCode(code)
    if (existing) throw new StudentAlreadyExistsError(code)

    const student = await ports.students.create({
      studentCode: code,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      careerId: input.careerId ?? null,
    })

    // Si el ingreso no procede, la ficha recién creada se elimina
    // (acción compensatoria: no deben quedar estudiantes «huérfanos»).
    try {
      const record = await checkInStudent(ports, student, input, {
        allowAdditionalLab: false,
        checkinMethod: input.checkinMethod,
      })
      return { student, record }
    } catch (error) {
      await ports.students.delete(student.id)
      throw error
    }
  }
}
