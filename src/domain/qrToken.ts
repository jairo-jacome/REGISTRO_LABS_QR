/**
 * Token del código QR dinámico (anti-suplantación).
 *
 *   v1.<session_uuid>.<step>.<sig>
 *
 *   step = floor(epoch_seconds / rotation_seconds)
 *   sig  = primeros 16 hex de HMAC-SHA256(secreto_de_sesión, session_uuid || '.' || step)
 *
 * El secreto (32 bytes aleatorios por sesión) vive SOLO en el servidor:
 * el navegador recibe tokens ya firmados y nunca puede fabricarlos.
 * Este módulo es puro: el HMAC se inyecta como función (Web Crypto en el
 * navegador/Node, pgcrypto en PostgreSQL), de modo que el dominio no
 * depende de ninguna tecnología.
 */

export const QR_TOKEN_VERSION = 'v1'
/** Longitud de la firma truncada (16 hex = 64 bits). */
export const QR_SIGNATURE_HEX_LENGTH = 16
/** Pasos anteriores aceptados como gracia (el actual + 1 anterior). */
export const QR_GRACE_STEPS = 1

export interface QrTokenParts {
  sessionId: string
  step: number
  signature: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const STEP_RE = /^(0|[1-9][0-9]{0,11})$/
const SIG_RE = new RegExp(`^[0-9a-f]{${QR_SIGNATURE_HEX_LENGTH}}$`)

export function formatQrToken(parts: QrTokenParts): string {
  return `${QR_TOKEN_VERSION}.${parts.sessionId}.${parts.step}.${parts.signature}`
}

/** Analiza un token; devuelve null si el formato no es exactamente el esperado. */
export function parseQrToken(raw: string | null | undefined): QrTokenParts | null {
  if (typeof raw !== 'string') return null
  const pieces = raw.trim().split('.')
  if (pieces.length !== 4) return null
  const [version, sessionId, step, signature] = pieces
  if (version !== QR_TOKEN_VERSION) return null
  if (!UUID_RE.test(sessionId) || !STEP_RE.test(step) || !SIG_RE.test(signature)) return null
  return { sessionId, step: Number(step), signature }
}

/** Mensaje que se firma: session_uuid || '.' || step. */
export function qrSigningMessage(sessionId: string, step: number): string {
  return `${sessionId}.${step}`
}

// ---------- Aritmética de pasos ----------

export function qrStepAt(epochMs: number, rotationSeconds: number): number {
  return Math.floor(epochMs / 1000 / rotationSeconds)
}

export function qrStepStartMs(step: number, rotationSeconds: number): number {
  return step * rotationSeconds * 1000
}

export function qrStepEndMs(step: number, rotationSeconds: number): number {
  return (step + 1) * rotationSeconds * 1000
}

/** Segundos que faltan para que el QR rote (1..rotationSeconds). */
export function secondsUntilNextRotation(epochMs: number, rotationSeconds: number): number {
  const step = qrStepAt(epochMs, rotationSeconds)
  return Math.max(0, Math.ceil((qrStepEndMs(step, rotationSeconds) - epochMs) / 1000))
}

/** Edad del token: segundos transcurridos desde el inicio de su paso. */
export function qrTokenAgeSeconds(step: number, epochMs: number, rotationSeconds: number): number {
  return Math.floor(epochMs / 1000 - step * rotationSeconds)
}

export type QrStepVerdict = 'current' | 'grace' | 'expired' | 'future'

/**
 * Ventana de aceptación: el paso actual o el inmediatamente anterior
 * (gracia para quien escaneó justo antes de la rotación). Un paso futuro
 * nunca lo emite el servidor, así que se trata como token inválido.
 */
export function evaluateQrStep(
  tokenStep: number,
  epochMs: number,
  rotationSeconds: number,
): { verdict: QrStepVerdict; ageSeconds: number } {
  const current = qrStepAt(epochMs, rotationSeconds)
  const ageSeconds = qrTokenAgeSeconds(tokenStep, epochMs, rotationSeconds)
  let verdict: QrStepVerdict
  if (tokenStep > current) verdict = 'future'
  else if (tokenStep === current) verdict = 'current'
  else if (current - tokenStep <= QR_GRACE_STEPS) verdict = 'grace'
  else verdict = 'expired'
  return { verdict, ageSeconds }
}

export function isAcceptedStep(verdict: QrStepVerdict): boolean {
  return verdict === 'current' || verdict === 'grace'
}

// ---------- Firma ----------

/** HMAC-SHA256 inyectado por la infraestructura. */
export type HmacSha256 = (key: Uint8Array, message: string) => Promise<Uint8Array>

export function bytesToHex(bytes: Uint8Array): string {
  let out = ''
  for (const b of bytes) out += b.toString(16).padStart(2, '0')
  return out
}

export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) throw new Error('Hex inválido')
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

export async function signQrStep(
  hmac: HmacSha256,
  secret: Uint8Array,
  sessionId: string,
  step: number,
): Promise<string> {
  const mac = await hmac(secret, qrSigningMessage(sessionId, step))
  return bytesToHex(mac).slice(0, QR_SIGNATURE_HEX_LENGTH)
}

export async function issueQrToken(
  hmac: HmacSha256,
  secret: Uint8Array,
  sessionId: string,
  step: number,
): Promise<string> {
  return formatQrToken({ sessionId, step, signature: await signQrStep(hmac, secret, sessionId, step) })
}

/** Comparación en tiempo constante (no filtra cuántos caracteres coinciden). */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function verifyQrSignature(
  hmac: HmacSha256,
  secret: Uint8Array,
  parts: QrTokenParts,
): Promise<boolean> {
  const expected = await signQrStep(hmac, secret, parts.sessionId, parts.step)
  return constantTimeEqual(expected, parts.signature)
}

// ---------- URL del QR ----------

/** URL que codifica el QR: <origen>/r?t=<token>. */
export function buildQrScanUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/r?t=${encodeURIComponent(token)}`
}
