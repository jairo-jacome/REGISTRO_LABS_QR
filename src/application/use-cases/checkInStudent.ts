import type {
  CatalogRepository,
  Clock,
  ClassNoteRepository,
  LaboratoryRepository,
  NewUsageRecord,
  PeriodRepository,
  UsageRecordRepository,
} from '../ports'
import type { Student } from '@/domain/student'
import type { CheckinMethod, UsageRecord } from '@/domain/usageRecord'
import { studentFullName } from '@/domain/student'
import { hasFreeSpots } from '@/domain/laboratory'
import { formatSchedule, slotInProgress } from '@/domain/schedule'
import { toIsoDate } from '@/domain/week'
import {
  AlreadyInLaboratoryError,
  ClassCancelledError,
  DuplicateActiveSessionError,
  LaboratoryFullError,
  LaboratoryInactiveError,
  LaboratoryNotFoundError,
  NoActivePeriodError,
  OutsideClassHoursError,
  SubjectNotFoundError,
  SubjectWithoutLaboratoryError,
} from '@/domain/errors'

export interface CheckInDetails {
  /** El estudiante solo elige asignatura: laboratorio y docente se asignan desde ella. */
  subjectId: string
}

export interface CheckInDeps {
  records: UsageRecordRepository
  laboratories: LaboratoryRepository
  catalog: CatalogRepository
  periods: PeriodRepository
  classNotes: ClassNoteRepository
  /** Reloj inyectable (por defecto, el del sistema). */
  clock?: Clock
}

/**
 * Regla compartida de ingreso, usada por los tres flujos de registro.
 *
 * El laboratorio y el docente NO los elige el estudiante: se autocompletan
 * desde la asignatura seleccionada (igual que el sistema original).
 *
 * Invariantes:
 *  - debe existir un período académico activo
 *  - la asignatura debe existir y tener laboratorio asignado
 *  - la asignatura debe tener clase EN ESTE MOMENTO (su horario, con
 *    tolerancia de 15 min de ingreso anticipado) — fuera de horario se rechaza
 *  - la clase de hoy no debe estar suspendida en el calendario
 *  - el laboratorio debe estar activo y tener cupo
 *  - un estudiante nunca puede tener dos sesiones activas en el MISMO laboratorio
 *  - si allowAdditionalLab=false (registro rápido / primera vez), tampoco puede
 *    tener una sesión activa en otro laboratorio: para eso existe el flujo
 *    «Registrar otro laboratorio» (allowAdditionalLab=true)
 */
export async function checkInStudent(
  deps: CheckInDeps,
  student: Student,
  details: CheckInDetails,
  options: {
    allowAdditionalLab: boolean
    /** 'manual' por defecto; 'assisted' desde el registro asistido; 'qr' desde el QR. */
    checkinMethod?: CheckinMethod
    qrSessionId?: string | null
  },
): Promise<UsageRecord> {
  const period = await deps.periods.getActive()
  if (!period) throw new NoActivePeriodError()

  const subject = await deps.catalog.findSubjectById(details.subjectId)
  if (!subject) throw new SubjectNotFoundError()
  if (!subject.laboratoryId) throw new SubjectWithoutLaboratoryError(subject.name)

  // Solo en hora de clase (15 min de tolerancia para llegar antes)
  const now = deps.clock?.now() ?? new Date()
  const slot = slotInProgress(subject.schedule, now)
  if (!slot) {
    throw new OutsideClassHoursError(subject.name, formatSchedule(subject.schedule))
  }

  // La clase de hoy no debe estar suspendida en el calendario
  const today = toIsoDate(now)
  const todayNotes = await deps.classNotes.listBetween(today, today)
  const cancelled = todayNotes.find(
    (n) => n.subjectId === subject.id && n.type === 'cancelled',
  )
  if (cancelled) throw new ClassCancelledError(subject.name, cancelled.note)

  const lab = await deps.laboratories.findById(subject.laboratoryId)
  if (!lab) throw new LaboratoryNotFoundError()
  if (!lab.isActive) throw new LaboratoryInactiveError(lab.name)

  const activeSessions = await deps.records.findActiveByStudent(student.id)

  const inSameLab = activeSessions.find((s) => s.laboratoryId === lab.id)
  if (inSameLab) {
    throw new AlreadyInLaboratoryError(studentFullName(student), lab.name)
  }

  if (!options.allowAdditionalLab && activeSessions.length > 0) {
    const otherLab = await deps.laboratories.findById(activeSessions[0].laboratoryId)
    throw new DuplicateActiveSessionError(
      studentFullName(student),
      otherLab?.name ?? 'otro laboratorio',
    )
  }

  const activeCount = await deps.records.countActiveByLaboratory(lab.id)
  if (!hasFreeSpots(lab, activeCount)) {
    throw new LaboratoryFullError(lab.name, lab.capacity)
  }

  const input: NewUsageRecord = {
    studentId: student.id,
    laboratoryId: lab.id,
    subjectId: subject.id,
    teacherId: subject.teacherId,
    periodId: period.id,
    checkinMethod: options.checkinMethod ?? 'manual',
    qrSessionId: options.qrSessionId ?? null,
  }
  return deps.records.checkIn(input)
}
