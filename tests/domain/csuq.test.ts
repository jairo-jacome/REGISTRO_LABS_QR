import { describe, expect, it } from 'vitest'
import {
  CSUQ_ITEMS,
  CSUQ_NORMS,
  CSUQ_SCALE_ITEMS,
  cronbachAlpha,
  csuqParticipantScores,
  csuqScaleReliability,
  csuqSummary,
  isCsuqSubmitStatus,
  isValidCsuqAnswers,
  mean,
  normalizeCsuqComment,
  sampleVariance,
  type CsuqAnswer,
} from '@/domain/csuq'

/** 16 respuestas: los ítems indicados toman los valores dados; el resto `fill`. */
function answers(values: Record<number, CsuqAnswer>, fill: CsuqAnswer = 2): CsuqAnswer[] {
  return Array.from({ length: 16 }, (_, i) => (i + 1 in values ? values[i + 1] : fill))
}

describe('instrumento CSUQ v3', () => {
  it('16 ítems: 6 de uso, 6 de información, 3 de interfaz y el 16 solo global', () => {
    expect(CSUQ_ITEMS).toHaveLength(16)
    expect(CSUQ_ITEMS.map((i) => i.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
    expect(CSUQ_ITEMS.filter((i) => i.subscale === 'sysUse')).toHaveLength(6)
    expect(CSUQ_ITEMS.filter((i) => i.subscale === 'infoQual')).toHaveLength(6)
    expect(CSUQ_ITEMS.filter((i) => i.subscale === 'intQual')).toHaveLength(3)
    expect(CSUQ_ITEMS[15]).toMatchObject({ id: 16, subscale: null })
    expect(CSUQ_SCALE_ITEMS.overall).toHaveLength(16)
    expect(CSUQ_ITEMS[2].text).toBe('Puedo registrar mi asistencia rápidamente con este sistema.')
  })

  it('normas de Lewis (2002)', () => {
    expect(CSUQ_NORMS).toEqual({ overall: 2.82, sysUse: 2.8, infoQual: 3.02, intQual: 2.49 })
  })
})

describe('validación de respuestas', () => {
  it('acepta 16 valores 1..7 o null («No aplica»)', () => {
    expect(isValidCsuqAnswers(answers({}))).toBe(true)
    expect(isValidCsuqAnswers(answers({ 1: 1, 2: 7, 3: null }))).toBe(true)
    expect(isValidCsuqAnswers(Array(16).fill(null))).toBe(true)
  })

  it('rechaza longitud, rango, decimales y tipos incorrectos', () => {
    expect(isValidCsuqAnswers(answers({}).slice(0, 15))).toBe(false)
    expect(isValidCsuqAnswers([...answers({}), 1])).toBe(false)
    expect(isValidCsuqAnswers(answers({ 4: 0 }))).toBe(false)
    expect(isValidCsuqAnswers(answers({ 4: 8 }))).toBe(false)
    expect(isValidCsuqAnswers(answers({ 4: 2.5 }))).toBe(false)
    expect(isValidCsuqAnswers(answers({ 4: '3' as unknown as number }))).toBe(false)
    expect(isValidCsuqAnswers(answers({ 4: undefined as unknown as number }))).toBe(false)
    expect(isValidCsuqAnswers(null)).toBe(false)
  })

  it('estados del servidor y comentario', () => {
    expect(isCsuqSubmitStatus('already_answered')).toBe(true)
    expect(isCsuqSubmitStatus('otro')).toBe(false)
    expect(normalizeCsuqComment('  hola  ')).toBe('hola')
    expect(normalizeCsuqComment('   ')).toBeNull()
    expect(normalizeCsuqComment(null)).toBeNull()
  })
})

describe('puntajes por participante (Lewis)', () => {
  it('media de los ítems respondidos de cada escala', () => {
    // Uso: 1,2,3,2,1,3 → 12/6 = 2
    // Información: 3,4,NA,3,2,3 → 15/5 = 3
    // Interfaz: 2,NA,NA → 2
    // Global: 31 / 13 respondidos = 2,384615…
    const a = [1, 2, 3, 2, 1, 3, 3, 4, null, 3, 2, 3, 2, null, null, 2]
    const s = csuqParticipantScores(a)
    expect(s.sysUse).toBe(2)
    expect(s.infoQual).toBe(3)
    expect(s.intQual).toBe(2)
    expect(s.overall).toBeCloseTo(31 / 13, 10)
  })

  it('una escala con todo «No aplica» no tiene puntaje', () => {
    const s = csuqParticipantScores(answers({ 13: null, 14: null, 15: null }, 4))
    expect(s.intQual).toBeNull()
    expect(s.sysUse).toBe(4)
    expect(s.overall).toBe(4)
    expect(csuqParticipantScores(Array(16).fill(null)).overall).toBeNull()
  })
})

describe('estadística', () => {
  it('media y varianza muestral', () => {
    expect(mean([])).toBeNull()
    expect(mean([1, 2, 6])).toBe(3)
    expect(sampleVariance([3])).toBeNull()
    // (−2/3)² + (−2/3)² + (4/3)² = 24/9 → /2 = 4/3
    expect(sampleVariance([3, 3, 5])).toBeCloseTo(4 / 3, 12)
  })

  it('alfa de Cronbach sobre un conjunto calculado a mano', () => {
    // Ítems: var(1,2,3) = 1, var(2,3,4) = 1, var(3,3,5) = 4/3 → Σ = 10/3
    // Totales 6, 8, 12 → var = 28/3
    // α = 3/2 · (1 − (10/3)/(28/3)) = 3/2 · 18/28 = 27/28 = 0,9642857…
    const rows = [
      [1, 2, 3],
      [2, 3, 3],
      [3, 4, 5],
    ]
    expect(cronbachAlpha(rows)).toBeCloseTo(27 / 28, 12)
  })

  it('ítems idénticos → α = 1; casos insuficientes o varianza 0 → null', () => {
    expect(cronbachAlpha([[1, 1], [2, 2], [3, 3]])).toBeCloseTo(1, 12)
    expect(cronbachAlpha([[1, 2, 3]])).toBeNull()
    expect(cronbachAlpha([])).toBeNull()
    expect(cronbachAlpha([[2, 2], [2, 2]])).toBeNull()
    expect(cronbachAlpha([[1], [2]])).toBeNull()
  })

  it('la confiabilidad de una escala usa solo casos completos', () => {
    const responses = [
      answers({ 13: 1, 14: 2, 15: 3 }),
      answers({ 13: 2, 14: 3, 15: 3 }),
      answers({ 13: 3, 14: 4, 15: 5 }),
      answers({ 13: 1, 14: null, 15: 7 }),
    ]
    const r = csuqScaleReliability(responses, 'intQual')
    expect(r.n).toBe(3)
    expect(r.alpha).toBeCloseTo(27 / 28, 12)
    // Uso del sistema: 4 casos completos con todo 2 → varianza 0 → «—»
    expect(csuqScaleReliability(responses, 'sysUse')).toEqual({ alpha: null, n: 4 })
    expect(csuqScaleReliability(responses, 'overall').n).toBe(3)
  })
})

describe('resumen agregado', () => {
  it('medias de escala = media de los puntajes de los participantes', () => {
    const p1 = [1, 2, 3, 2, 1, 3, 3, 4, null, 3, 2, 3, 2, null, null, 2] // global 31/13
    const p2 = answers({}, 4) // todo 4
    const s = csuqSummary([p1, p2])
    expect(s.responses).toBe(2)
    const by = Object.fromEntries(s.scales.map((x) => [x.scale, x]))
    expect(by.sysUse.mean).toBe(3) // (2 + 4) / 2
    expect(by.infoQual.mean).toBe(3.5) // (3 + 4) / 2
    expect(by.intQual.mean).toBe(3) // (2 + 4) / 2
    expect(by.overall.mean).toBeCloseTo((31 / 13 + 4) / 2, 10)
    expect(by.overall.norm).toBe(2.82)
    expect(by.overall.alphaN).toBe(1) // p1 tiene «No aplica»
    expect(by.overall.alpha).toBeNull()
    expect(by.sysUse.alphaN).toBe(2)

    const item9 = s.items[8]
    expect(item9).toMatchObject({ id: 9, mean: 4, answered: 1, notApplicable: 1 })
    expect(s.items[0]).toMatchObject({ id: 1, mean: 2.5, answered: 2, notApplicable: 0 })
  })

  it('sin respuestas todo queda vacío', () => {
    const s = csuqSummary([])
    expect(s.responses).toBe(0)
    expect(s.scales.every((x) => x.mean === null && x.alpha === null && x.n === 0)).toBe(true)
    expect(s.items.every((x) => x.mean === null)).toBe(true)
  })
})
