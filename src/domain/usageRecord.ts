/**
 * Registro de uso de laboratorio: el agregado central del dominio.
 * Una sesión está activa mientras checkOutAt sea null.
 * Un estudiante puede tener sesiones activas en varios laboratorios a la vez
 * (vía «Registrar otro laboratorio»), pero nunca dos en el mismo laboratorio.
 */
export interface UsageRecord {
  id: string
  studentId: string
  laboratoryId: string
  subjectId: string | null
  teacherId: string | null
  /** Período académico activo al momento del ingreso. */
  periodId: string | null
  checkInAt: string
  checkOutAt: string | null
}

export function isSessionActive(record: Pick<UsageRecord, 'checkOutAt'>): boolean {
  return record.checkOutAt === null
}

export function sessionDurationMinutes(
  record: Pick<UsageRecord, 'checkInAt' | 'checkOutAt'>,
  now: Date = new Date(),
): number {
  const end = record.checkOutAt ? new Date(record.checkOutAt) : now
  const start = new Date(record.checkInAt)
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000))
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return `${h}h ${m.toString().padStart(2, '0')}m`
}
