/**
 * Caso de uso del código QR dinámico. La aplicación NO firma ni valida
 * tokens: eso lo hace el servidor detrás del puerto QrGateway.
 */
import type { DateRange, Ports } from '../ports'
import { computeQrIndicators, type QrIndicators } from '@/domain/scanAttempt'

export interface QrStats extends QrIndicators {
  range: DateRange
}

export function makeGetQrStats(ports: Pick<Ports, 'qr'>) {
  return async function getQrStats(range: DateRange): Promise<QrStats> {
    const [sessions, attempts] = await Promise.all([
      ports.qr.listSessions(range),
      ports.qr.listScanAttempts(range),
    ])
    return { range, ...computeQrIndicators(sessions, attempts) }
  }
}
