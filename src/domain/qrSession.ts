/**
 * Sesión QR: la abre el técnico/docente para una asignatura que tiene
 * clase en este momento. Mientras está abierta, la pantalla del
 * laboratorio muestra un QR que rota cada `rotationSeconds`.
 * Se cierra manualmente o, como máximo, al terminar la franja de clase.
 */
import { InvalidRotationSecondsError } from './errors'

export const DEFAULT_ROTATION_SECONDS = 30
export const MIN_ROTATION_SECONDS = 10
export const MAX_ROTATION_SECONDS = 120

export interface QrSession {
  id: string
  subjectId: string
  laboratoryId: string
  rotationSeconds: number
  openedAt: string
  /** Fin de la franja de clase: después de esta hora el QR deja de valer. */
  closesAt: string
  closedAt: string | null
  openedBy: string | null
}

export type QrSessionStatus = 'open' | 'closed' | 'expired'

export function isValidRotationSeconds(value: number): boolean {
  return (
    Number.isInteger(value) && value >= MIN_ROTATION_SECONDS && value <= MAX_ROTATION_SECONDS
  )
}

export function assertRotationSeconds(value: number): number {
  if (!isValidRotationSeconds(value)) throw new InvalidRotationSecondsError()
  return value
}

export function qrSessionStatus(
  session: Pick<QrSession, 'closedAt' | 'closesAt'>,
  now: Date,
): QrSessionStatus {
  if (session.closedAt !== null) return 'closed'
  if (now.getTime() >= new Date(session.closesAt).getTime()) return 'expired'
  return 'open'
}

export function isQrSessionOpen(session: Pick<QrSession, 'closedAt' | 'closesAt'>, now: Date): boolean {
  return qrSessionStatus(session, now) === 'open'
}
