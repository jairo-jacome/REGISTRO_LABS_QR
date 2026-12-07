/**
 * Caso de uso del código QR dinámico. La aplicación NO firma ni valida
 * tokens: eso lo hace el servidor detrás del puerto QrGateway.
 */
import type { Ports, QrDisplayToken } from '../ports'
import { buildQrScanUrl } from '@/domain/qrToken'

export interface QrDisplay extends QrDisplayToken {
  /** URL que codifica el QR (`<origen>/r?t=<token>`), o null si la sesión terminó. */
  url: string | null
  /** Segundos que faltan para la próxima rotación según el reloj del servidor. */
  secondsLeft: number
}

export function makeGetQrDisplay(ports: Pick<Ports, 'qr'>) {
  return async function getQrDisplay(sessionId: string, origin: string): Promise<QrDisplay> {
    const current = await ports.qr.currentToken(sessionId)
    const secondsLeft =
      current.validUntil === null
        ? 0
        : Math.max(
            0,
            Math.ceil(
              (new Date(current.validUntil).getTime() - new Date(current.serverNow).getTime()) / 1000,
            ),
          )
    return {
      ...current,
      url: current.token ? buildQrScanUrl(origin, current.token) : null,
      secondsLeft,
    }
  }
}
