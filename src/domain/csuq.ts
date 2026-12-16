/**
 * Cuestionario CSUQ v3 (Computer System Usability Questionnaire, Lewis):
 * 16 ítems, escala 1–7 (1 = Totalmente de acuerdo, 7 = Totalmente en
 * desacuerdo) y «No aplica» (null). Menor puntaje = mejor usabilidad.
 *
 * Puntajes (Lewis): por participante, cada subescala es la media de los
 * ítems RESPONDIDOS de esa subescala y el global es la media de los ítems
 * respondidos 1–16. La confiabilidad (alfa de Cronbach) se calcula solo
 * con casos completos (sin «No aplica»).
 *
 * Funciones puras, sin dependencias externas.
 */

export type CsuqSubscale = 'sysUse' | 'infoQual' | 'intQual'
export type CsuqScale = CsuqSubscale | 'overall'

export interface CsuqItem {
  /** 1..16 */
  id: number
  text: string
  /** null solo para el ítem 16 (cuenta únicamente en el global). */
  subscale: CsuqSubscale | null
}

export const CSUQ_ITEMS: readonly CsuqItem[] = [
  { id: 1, subscale: 'sysUse', text: 'En general, estoy satisfecho/a con lo fácil que es usar este sistema.' },
  { id: 2, subscale: 'sysUse', text: 'Es sencillo usar este sistema.' },
  { id: 3, subscale: 'sysUse', text: 'Puedo registrar mi asistencia rápidamente con este sistema.' },
  { id: 4, subscale: 'sysUse', text: 'Me siento cómodo/a usando este sistema.' },
  { id: 5, subscale: 'sysUse', text: 'Fue fácil aprender a usar este sistema.' },
  { id: 6, subscale: 'sysUse', text: 'Creo que pude usar el sistema con soltura rápidamente.' },
  { id: 7, subscale: 'infoQual', text: 'El sistema muestra mensajes de error que indican claramente cómo resolver el problema.' },
  { id: 8, subscale: 'infoQual', text: 'Cuando cometo un error al usar el sistema, me recupero fácil y rápidamente.' },
  { id: 9, subscale: 'infoQual', text: 'La información que muestra el sistema (mensajes en pantalla e indicaciones) es clara.' },
  { id: 10, subscale: 'infoQual', text: 'Es fácil encontrar la información que necesito.' },
  { id: 11, subscale: 'infoQual', text: 'La información que muestra el sistema me ayuda a completar el registro.' },
  { id: 12, subscale: 'infoQual', text: 'La organización de la información en las pantallas del sistema es clara.' },
  { id: 13, subscale: 'intQual', text: 'La interfaz de este sistema es agradable.' },
  { id: 14, subscale: 'intQual', text: 'Me gusta usar la interfaz de este sistema.' },
  { id: 15, subscale: 'intQual', text: 'Este sistema tiene todas las funciones y capacidades que espero.' },
  { id: 16, subscale: null, text: 'En general, estoy satisfecho/a con este sistema.' },
]

export const CSUQ_ITEM_COUNT = 16
export const CSUQ_SCALE_MIN = 1
export const CSUQ_SCALE_MAX = 7
export const CSUQ_SCALE_VALUES = [1, 2, 3, 4, 5, 6, 7] as const
export const CSUQ_SCALE_LABELS = {
  min: 'Totalmente de acuerdo',
  max: 'Totalmente en desacuerdo',
  notApplicable: 'No aplica',
} as const
export const CSUQ_COMMENT_MAX = 1000

export const CSUQ_SUBSCALE_LABELS: Record<CsuqScale, string> = {
  sysUse: 'Uso del sistema',
  infoQual: 'Calidad de la información',
  intQual: 'Calidad de la interfaz',
  overall: 'Global',
}

/** Ítems (1..16) de cada escala. */
export const CSUQ_SCALE_ITEMS: Record<CsuqScale, readonly number[]> = {
  sysUse: [1, 2, 3, 4, 5, 6],
  infoQual: [7, 8, 9, 10, 11, 12],
  intQual: [13, 14, 15],
  overall: CSUQ_ITEMS.map((i) => i.id),
}

/** Normas de referencia (Lewis, 2002). */
export const CSUQ_NORMS: Record<CsuqScale, number> = {
  overall: 2.82,
  sysUse: 2.8,
  infoQual: 3.02,
  intQual: 2.49,
}

export const CSUQ_SCALES: readonly CsuqScale[] = ['overall', 'sysUse', 'infoQual', 'intQual']

/** Una respuesta: 1..7 o null («No aplica»). */
export type CsuqAnswer = number | null

export function isValidCsuqAnswer(value: unknown): value is CsuqAnswer {
  return (
    value === null ||
    (typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= CSUQ_SCALE_MIN &&
      value <= CSUQ_SCALE_MAX)
  )
}

/** 16 respuestas, cada una 1..7 o null. */
export function isValidCsuqAnswers(answers: unknown): answers is CsuqAnswer[] {
  return (
    Array.isArray(answers) &&
    answers.length === CSUQ_ITEM_COUNT &&
    answers.every((a) => isValidCsuqAnswer(a))
  )
}

// ---------- Envío ----------

export type CsuqSubmitStatus =
  | 'ok'
  | 'closed'
  | 'invalid'
  | 'not_registered'
  | 'no_usage'
  | 'already_answered'

const SUBMIT_STATUSES: readonly CsuqSubmitStatus[] = [
  'ok',
  'closed',
  'invalid',
  'not_registered',
  'no_usage',
  'already_answered',
]

export function isCsuqSubmitStatus(value: unknown): value is CsuqSubmitStatus {
  return typeof value === 'string' && (SUBMIT_STATUSES as readonly string[]).includes(value)
}

export const CSUQ_CLOSED_MESSAGE = 'La encuesta no está disponible en este momento.'

export const CSUQ_STATUS_MESSAGES: Record<CsuqSubmitStatus, string> = {
  ok: 'Gracias, su respuesta quedó registrada.',
  closed: CSUQ_CLOSED_MESSAGE,
  invalid: 'No se pudo registrar la respuesta: revise los datos e intente de nuevo.',
  not_registered: 'El código no está registrado en el sistema.',
  no_usage: 'Este código aún no tiene registros de uso del sistema.',
  already_answered: 'Este código ya respondió la encuesta.',
}

/** Comentario normalizado: sin espacios sobrantes y null si queda vacío. */
export function normalizeCsuqComment(raw: string | null | undefined): string | null {
  const t = (raw ?? '').trim()
  return t === '' ? null : t
}

// ---------- Puntajes ----------

export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((a, b) => a + b, 0) / values.length
}

/** Varianza muestral (n − 1). null con menos de 2 valores. */
export function sampleVariance(values: readonly number[]): number | null {
  if (values.length < 2) return null
  const m = values.reduce((a, b) => a + b, 0) / values.length
  return values.reduce((acc, v) => acc + (v - m) ** 2, 0) / (values.length - 1)
}

const answered = (answers: readonly CsuqAnswer[], items: readonly number[]): number[] =>
  items.map((id) => answers[id - 1]).filter((v): v is number => typeof v === 'number')

export type CsuqScores = Record<CsuqScale, number | null>

/** Puntajes de un participante: media de los ítems respondidos de cada escala. */
export function csuqParticipantScores(answers: readonly CsuqAnswer[]): CsuqScores {
  return {
    overall: mean(answered(answers, CSUQ_SCALE_ITEMS.overall)),
    sysUse: mean(answered(answers, CSUQ_SCALE_ITEMS.sysUse)),
    infoQual: mean(answered(answers, CSUQ_SCALE_ITEMS.infoQual)),
    intQual: mean(answered(answers, CSUQ_SCALE_ITEMS.intQual)),
  }
}

/**
 * Alfa de Cronbach. `rows` = participantes, columnas = ítems (todos
 * completos). α = k/(k−1) · (1 − Σ var(ítem) / var(total)).
 * null si hay menos de 2 participantes, menos de 2 ítems o la varianza
 * del total es 0.
 */
export function cronbachAlpha(rows: readonly (readonly number[])[]): number | null {
  if (rows.length < 2) return null
  const k = rows[0].length
  if (k < 2 || rows.some((r) => r.length !== k)) return null
  let itemVarSum = 0
  for (let j = 0; j < k; j++) itemVarSum += sampleVariance(rows.map((r) => r[j])) ?? 0
  const totalVar = sampleVariance(rows.map((r) => r.reduce((a, b) => a + b, 0)))
  if (totalVar === null || totalVar === 0) return null
  return (k / (k - 1)) * (1 - itemVarSum / totalVar)
}

export interface CsuqReliability {
  alpha: number | null
  /** casos completos usados */
  n: number
}

/** Alfa de una escala con los participantes que respondieron TODOS sus ítems. */
export function csuqScaleReliability(
  responses: readonly (readonly CsuqAnswer[])[],
  scale: CsuqScale,
): CsuqReliability {
  const items = CSUQ_SCALE_ITEMS[scale]
  const complete = responses
    .map((a) => items.map((id) => a[id - 1]))
    .filter((row): row is number[] => row.every((v) => typeof v === 'number'))
  return { alpha: cronbachAlpha(complete), n: complete.length }
}

export interface CsuqScaleSummary {
  scale: CsuqScale
  label: string
  /** media de los puntajes de los participantes */
  mean: number | null
  /** participantes con puntaje en la escala */
  n: number
  norm: number
  alpha: number | null
  /** casos completos usados para alfa */
  alphaN: number
}

export interface CsuqItemSummary {
  id: number
  text: string
  subscale: CsuqSubscale | null
  mean: number | null
  /** respuestas 1..7 */
  answered: number
  notApplicable: number
}

export interface CsuqSummary {
  responses: number
  scales: CsuqScaleSummary[]
  items: CsuqItemSummary[]
}

/** Resumen agregado de todas las respuestas. */
export function csuqSummary(responses: readonly (readonly CsuqAnswer[])[]): CsuqSummary {
  const scores = responses.map((a) => csuqParticipantScores(a))
  const scales = CSUQ_SCALES.map((scale): CsuqScaleSummary => {
    const values = scores.map((s) => s[scale]).filter((v): v is number => v !== null)
    const rel = csuqScaleReliability(responses, scale)
    return {
      scale,
      label: CSUQ_SUBSCALE_LABELS[scale],
      mean: mean(values),
      n: values.length,
      norm: CSUQ_NORMS[scale],
      alpha: rel.alpha,
      alphaN: rel.n,
    }
  })
  const items = CSUQ_ITEMS.map((item): CsuqItemSummary => {
    const values = responses
      .map((a) => a[item.id - 1])
      .filter((v): v is number => typeof v === 'number')
    return {
      id: item.id,
      text: item.text,
      subscale: item.subscale,
      mean: mean(values),
      answered: values.length,
      notApplicable: responses.length - values.length,
    }
  })
  return { responses: responses.length, scales, items }
}

