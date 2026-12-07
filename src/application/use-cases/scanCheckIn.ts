/**
 * Caso de uso del código QR dinámico. La aplicación NO firma ni valida
 * tokens: eso lo hace el servidor detrás del puerto QrGateway.
 */
import type { Ports, TokenCheckInInput } from '../ports'
import { scanMessage, type ScanOutcome } from '@/domain/scanAttempt'

export function makeScanCheckIn(ports: Pick<Ports, 'qr'>) {
  return async function scanCheckIn(input: TokenCheckInInput): Promise<ScanOutcome> {
    const clean = (v: string | null | undefined) => {
      const t = (v ?? '').trim()
      return t === '' ? null : t
    }
    const outcome = await ports.qr.checkInWithToken({
      token: (input.token ?? '').trim(),
      studentCode: (input.studentCode ?? '').trim(),
      firstName: clean(input.firstName),
      lastName: clean(input.lastName),
      careerId: clean(input.careerId),
    })
    // El mensaje mostrado al estudiante siempre sale del dominio (español)
    return { ...outcome, message: scanMessage(outcome.result, outcome.reason) }
  }
}
