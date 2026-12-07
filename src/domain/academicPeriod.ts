/**
 * Período académico. Solo puede haber UNO activo a la vez:
 * todos los registros de uso se asocian al período activo.
 */
export interface AcademicPeriod {
  id: string
  /** Ej. "Marzo - Julio 2026" */
  name: string
  /** Fecha de inicio (ISO date, ej. 2026-03-01) */
  startDate: string
  /** Fecha de fin (ISO date) */
  endDate: string
  isActive: boolean
}
