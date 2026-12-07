/**
 * Caso de uso del código QR dinámico. La aplicación NO firma ni valida
 * tokens: eso lo hace el servidor detrás del puerto QrGateway.
 */
import type { Ports } from '../ports'

export function makeCloseQrSession(ports: Pick<Ports, 'qr'>) {
  return async function closeQrSession(sessionId: string): Promise<void> {
    await ports.qr.closeSession(sessionId)
  }
}
