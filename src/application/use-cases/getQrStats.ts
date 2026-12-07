/**
 * Caso de uso: indicadores del QR dinámico (tesis) para un rango de fechas,
 * incluida la cobertura de asistencia por sesión (registrados ÷ matriculados).
 */
import type { DateRange, Ports } from '../ports'
import { subjectLabel } from '@/domain/catalog'
import {
  attendanceCoverage,
  computeQrIndicators,
  validScansBySession,
  type QrIndicators,
} from '@/domain/scanAttempt'

export interface QrSessionCoverage {
  sessionId: string
  subjectId: string
  subjectLabel: string
  laboratoryId: string
  openedAt: string
  rotationSeconds: number
  registered: number
  enrolled: number | null
  /** registrados ÷ matriculados en %, o null si no se conocen los matriculados */
  coveragePercent: number | null
}

export interface QrStats extends QrIndicators {
  range: DateRange
  sessions: QrSessionCoverage[]
}

export function makeGetQrStats(ports: Pick<Ports, 'qr' | 'catalog'>) {
  return async function getQrStats(range: DateRange): Promise<QrStats> {
    const [sessions, attempts, subjects] = await Promise.all([
      ports.qr.listSessions(range),
      ports.qr.listScanAttempts(range),
      ports.catalog.listSubjects(),
    ])
    const registered = validScansBySession(attempts)
    const coverage = sessions
      .map((s): QrSessionCoverage => {
        const subject = subjects.find((x) => x.id === s.subjectId)
        const count = registered.get(s.id) ?? 0
        const enrolled = subject?.enrolled ?? null
        return {
          sessionId: s.id,
          subjectId: s.subjectId,
          subjectLabel: subjectLabel(subject),
          laboratoryId: s.laboratoryId,
          openedAt: s.openedAt,
          rotationSeconds: s.rotationSeconds,
          registered: count,
          enrolled,
          coveragePercent: attendanceCoverage(count, enrolled),
        }
      })
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
    return { range, ...computeQrIndicators(sessions, attempts), sessions: coverage }
  }
}
