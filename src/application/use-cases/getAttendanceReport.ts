import type { Ports, SessionView } from '../ports'
import { subjectLabel } from '@/domain/catalog'

export interface AttendanceFilter {
  periodId: string
  subjectId: string
  /** Fecha de asistencia (ISO date: yyyy-mm-dd) */
  date: string
}

export interface AttendanceRow {
  no: number
  firstName: string
  lastName: string
  studentCode: string
}

export interface AttendanceReport {
  career: string
  subject: string
  teacher: string
  laboratory: string
  period: string
  attendanceDate: string
  rows: AttendanceRow[]
  sessions: SessionView[]
}

/** Encabezado compartido del reporte (autocompletado desde la asignatura). */
interface ReportHeader {
  career: string
  subject: string
  teacher: string
  laboratory: string
  period: string
}

async function buildHeader(
  ports: Pick<Ports, 'catalog' | 'laboratories' | 'periods'>,
  subjectId: string,
  periodId: string,
): Promise<ReportHeader | null> {
  const subject = await ports.catalog.findSubjectById(subjectId)
  if (!subject) return null
  const [careers, teachers, lab, periods] = await Promise.all([
    ports.catalog.listCareers(),
    ports.catalog.listTeachers(),
    subject.laboratoryId ? ports.laboratories.findById(subject.laboratoryId) : null,
    ports.periods.list(),
  ])
  return {
    career: careers.find((c) => c.id === subject.careerId)?.name ?? '—',
    subject: subjectLabel(subject),
    teacher: teachers.find((t) => t.id === subject.teacherId)?.fullName ?? '—',
    laboratory: lab?.name ?? '—',
    period: periods.find((p) => p.id === periodId)?.name ?? '—',
  }
}

/** Estudiantes únicos de un conjunto de sesiones, ordenados por apellido. */
function buildRows(sessions: SessionView[]): AttendanceRow[] {
  const seen = new Set<string>()
  const unique = sessions.filter((s) => {
    if (seen.has(s.student.id)) return false
    seen.add(s.student.id)
    return true
  })
  unique.sort((a, b) => a.student.lastName.localeCompare(b.student.lastName))
  return unique.map((s, i) => ({
    no: i + 1,
    firstName: s.student.firstName,
    lastName: s.student.lastName,
    studentCode: s.student.studentCode,
  }))
}

/** Fecha local yyyy-mm-dd de un ISO timestamp. */
function localDateKey(iso: string): string {
  const d = new Date(iso)
  const m = (d.getMonth() + 1).toString().padStart(2, '0')
  const day = d.getDate().toString().padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/**
 * Caso de uso: reporte de asistencia (formato institucional).
 * Dado período + asignatura + fecha, devuelve el encabezado autocompletado
 * (carrera, docente, laboratorio desde la asignatura) y la lista de
 * estudiantes que asistieron ese día.
 */
export function makeGetAttendanceReport(
  ports: Pick<Ports, 'records' | 'catalog' | 'laboratories' | 'periods'>,
) {
  return async function getAttendanceReport(
    filter: AttendanceFilter,
  ): Promise<AttendanceReport | null> {
    const [header, sessions] = await Promise.all([
      buildHeader(ports, filter.subjectId, filter.periodId),
      ports.records.listSessions({
        subjectId: filter.subjectId,
        periodId: filter.periodId,
        from: new Date(`${filter.date}T00:00:00`).toISOString(),
        to: new Date(`${filter.date}T23:59:59`).toISOString(),
      }),
    ])
    if (!header) return null

    return {
      ...header,
      attendanceDate: filter.date,
      rows: buildRows(sessions),
      sessions,
    }
  }
}

export interface PeriodAttendance {
  /** Un reporte de asistencia por cada fecha con clases, en orden cronológico. */
  days: AttendanceReport[]
  totalClasses: number
  totalAttendances: number
}

/**
 * Caso de uso: asistencia de TODO el período para una asignatura.
 * Agrupa los registros por fecha (una «clase» = un día con registros),
 * de modo que se pueda revisar e imprimir el período completo día por día.
 */
export function makeGetPeriodAttendance(
  ports: Pick<Ports, 'records' | 'catalog' | 'laboratories' | 'periods'>,
) {
  return async function getPeriodAttendance(filter: {
    periodId: string
    subjectId: string
  }): Promise<PeriodAttendance | null> {
    const [header, sessions] = await Promise.all([
      buildHeader(ports, filter.subjectId, filter.periodId),
      ports.records.listSessions({
        subjectId: filter.subjectId,
        periodId: filter.periodId,
      }),
    ])
    if (!header) return null

    const byDate = new Map<string, SessionView[]>()
    for (const s of sessions) {
      const key = localDateKey(s.checkInAt)
      const list = byDate.get(key) ?? []
      list.push(s)
      byDate.set(key, list)
    }

    const days: AttendanceReport[] = [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, daySessions]) => ({
        ...header,
        attendanceDate: date,
        rows: buildRows(daySessions),
        sessions: daySessions,
      }))

    return {
      days,
      totalClasses: days.length,
      totalAttendances: days.reduce((acc, d) => acc + d.rows.length, 0),
    }
  }
}
