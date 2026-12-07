/**
 * Caso de uso del código QR dinámico. La aplicación NO firma ni valida
 * tokens: eso lo hace el servidor detrás del puerto QrGateway.
 */
import type { Ports } from '../ports'
import type { QrSession } from '@/domain/qrSession'
import { assertRotationSeconds, DEFAULT_ROTATION_SECONDS } from '@/domain/qrSession'

export function makeOpenQrSession(ports: Pick<Ports, 'qr'>) {
  return async function openQrSession(input: {
    subjectId: string
    rotationSeconds?: number
  }): Promise<QrSession> {
    const rotationSeconds = assertRotationSeconds(input.rotationSeconds ?? DEFAULT_ROTATION_SECONDS)
    return ports.qr.openSession({ subjectId: input.subjectId, rotationSeconds })
  }
}
