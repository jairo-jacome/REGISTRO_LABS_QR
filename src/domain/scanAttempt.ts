/**
 * Intento de escaneo: cada vez que un estudiante envía el formulario de
 * un QR, el servidor guarda el resultado (también los rechazos). Con estos
 * registros se calculan los indicadores de la tesis.
 */

export const SCAN_RESULTS = [
  'valid',
  'expired',
  'invalid',
  'duplicate',
  'session_closed',
  'rule_rejected',
] as const

export type ScanResult = (typeof SCAN_RESULTS)[number]

/** Motivo de rechazo cuando el estudiante aún no existe y faltan sus datos. */
export const STUDENT_NOT_REGISTERED = 'STUDENT_NOT_REGISTERED'

export interface ScanAttempt {
  id: string
  sessionId: string | null
  studentId: string | null
  result: ScanResult
  /** Detalle del rechazo (p. ej. LAB_FULL) cuando result = 'rule_rejected'. */
  detail: string | null
  tokenStep: number | null
  /** Segundos desde que se emitió el token hasta que se escaneó. */
  tokenAgeSeconds: number | null
  createdAt: string
}

/** Respuesta del servidor a un escaneo. Nunca es una excepción: siempre un resultado. */
export interface ScanOutcome {
  ok: boolean
  result: ScanResult
  reason: string | null
  /** Mensaje en español listo para mostrar. */
  message: string
  tokenAgeSeconds: number | null
  checkIn?: {
    studentCode: string
    studentName: string
    laboratoryName: string
    subjectName: string
    /** Nombre + PAO + paralelo. */
    subjectLabel: string
    checkInAt: string
  }
}

export function isScanResult(value: unknown): value is ScanResult {
  return typeof value === 'string' && (SCAN_RESULTS as readonly string[]).includes(value)
}

const RESULT_MESSAGES: Record<ScanResult, string> = {
  valid: '¡Ingreso registrado!',
  expired:
    'El código QR expiró. Vuelve a escanear el código que se muestra ahora en la pantalla del laboratorio.',
  invalid:
    'El código QR no es válido. Escanea directamente el código que se muestra en la pantalla del laboratorio.',
  duplicate: 'Ya registraste tu ingreso en esta sesión. No es necesario volver a escanear.',
  session_closed: 'La sesión QR de esta clase ya fue cerrada. Consulta al técnico del laboratorio.',
  rule_rejected: 'No se pudo registrar el ingreso.',
}

const REASON_MESSAGES: Record<string, string> = {
  [STUDENT_NOT_REGISTERED]:
    'Es tu primer registro: completa tus nombres, apellidos y carrera para continuar.',
  INVALID_STUDENT_CODE: 'El código de estudiante debe ser numérico, de 4 a 6 dígitos.',
  NO_ACTIVE_PERIOD: 'No hay un período académico activo. Consulta al técnico del laboratorio.',
  CLASS_CANCELLED: 'La clase de hoy fue suspendida.',
  OUTSIDE_CLASS_HOURS: 'Está fuera de la hora de clase de esta asignatura.',
  LAB_INACTIVE: 'El laboratorio no está disponible en este momento.',
  LAB_FULL: 'El laboratorio está a su capacidad máxima.',
  SUBJECT_NOT_FOUND: 'La asignatura de esta sesión ya no existe.',
  SUBJECT_WITHOUT_LAB: 'La asignatura de esta sesión no tiene laboratorio asignado.',
  LAB_NOT_FOUND: 'El laboratorio de esta sesión ya no existe.',
  MISSING_REGISTRATION_DATA: 'Completa nombres, apellidos y carrera.',
}

export function scanMessage(result: ScanResult, reason: string | null): string {
  if (result === 'rule_rejected' && reason && REASON_MESSAGES[reason]) return REASON_MESSAGES[reason]
  return RESULT_MESSAGES[result]
}

export function needsRegistration(outcome: Pick<ScanOutcome, 'result' | 'reason'>): boolean {
  return outcome.result === 'rule_rejected' && outcome.reason === STUDENT_NOT_REGISTERED
}

// ---------- Indicadores (tesis) ----------

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

export interface QrIndicators {
  sessionsOpened: number
  /** Intentos de escaneo (sin contar los avisos de «primer registro»). */
  attempts: number
  /** Avisos de primer registro (el estudiante debe completar sus datos). */
  registrationPrompts: number
  counts: Record<ScanResult, number>
  /** Porcentajes sobre `attempts` (0–100, un decimal). */
  percent: Record<ScanResult, number>
  /** Mediana de la edad del token en los escaneos válidos (s). */
  medianTokenAgeValid: number | null
  /** Mediana de la edad del token en todos los escaneos con token legible (s). */
  medianTokenAgeAll: number | null
  /** Segundos de rotación usados por las sesiones del rango. */
  rotationSeconds: { values: number[]; average: number | null }
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function computeQrIndicators(
  sessions: { rotationSeconds: number }[],
  attempts: ScanAttempt[],
): QrIndicators {
  const counted = attempts.filter(
    (a) => !(a.result === 'rule_rejected' && a.detail === STUDENT_NOT_REGISTERED),
  )
  const counts = Object.fromEntries(SCAN_RESULTS.map((r) => [r, 0])) as Record<ScanResult, number>
  for (const a of counted) counts[a.result]++
  const total = counted.length
  const percent = Object.fromEntries(
    SCAN_RESULTS.map((r) => [r, total === 0 ? 0 : round1((counts[r] / total) * 100)]),
  ) as Record<ScanResult, number>

  const ages = (list: ScanAttempt[]) =>
    list.map((a) => a.tokenAgeSeconds).filter((v): v is number => typeof v === 'number')

  const rotations = sessions.map((s) => s.rotationSeconds)
  return {
    sessionsOpened: sessions.length,
    attempts: total,
    registrationPrompts: attempts.length - total,
    counts,
    percent,
    medianTokenAgeValid: median(ages(counted.filter((a) => a.result === 'valid'))),
    medianTokenAgeAll: median(ages(counted)),
    rotationSeconds: {
      values: [...new Set(rotations)].sort((a, b) => a - b),
      average:
        rotations.length === 0
          ? null
          : round1(rotations.reduce((acc, r) => acc + r, 0) / rotations.length),
    },
  }
}

// ---------- Cobertura de asistencia por sesión ----------

/**
 * Cobertura = registrados ÷ matriculados (porcentaje, un decimal). null si
 * no se conocen los matriculados (o son 0). Puede superar 100 % si se
 * registran estudiantes no matriculados (dato para revisar, no un error).
 */
export function attendanceCoverage(registered: number, enrolled: number | null): number | null {
  if (enrolled === null || enrolled <= 0) return null
  return round1((registered / enrolled) * 100)
}

/** Registrados por sesión QR = escaneos válidos (cada uno inserta un registro). */
export function validScansBySession(attempts: ScanAttempt[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const a of attempts) {
    if (a.result === 'valid' && a.sessionId) map.set(a.sessionId, (map.get(a.sessionId) ?? 0) + 1)
  }
  return map
}
