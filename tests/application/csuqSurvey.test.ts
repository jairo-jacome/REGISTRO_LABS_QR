/**
 * Encuesta CSUQ sobre el adaptador in-memory: mismos estados que la RPC
 * csuq_submit() de supabase/migrations/csuq_survey.sql.
 */
import { describe, expect, it } from 'vitest'
import type { CsuqAnswer } from '@/domain/csuq'
import { CSUQ_STATUS_MESSAGES } from '@/domain/csuq'
import { createApplication } from '@/application'
import { createMemoryPorts } from '@/infrastructure/memory'
import { DEMO_ADMIN, demoSeed } from '@/infrastructure/memory/demoSeed'
import { IDS, MONDAY_10AM, TECH, TestClock, setup } from '../helpers/fixtures'

const ANSWERS: CsuqAnswer[] = [1, 2, 3, 2, 1, 2, 3, 4, 2, 3, 2, 2, 1, 1, null, 2]

/** Estudiante 1 con un registro de uso cerrado; encuesta abierta. */
function openSurvey(options: { open?: boolean; requireUsage?: boolean } = {}) {
  return setup({
    mutate: (s) => {
      s.surveySettings = { open: options.open ?? true, requireUsage: options.requireUsage ?? true, updatedAt: null }
      s.records.push({
        id: '00000000-0000-4000-8000-00000000e001',
        studentId: IDS.student1,
        laboratoryId: IDS.labA,
        subjectId: IDS.subjectA,
        teacherId: null,
        periodId: IDS.period,
        checkInAt: '2026-12-01T14:00:00.000Z',
        checkOutAt: '2026-12-01T16:00:00.000Z',
        checkinMethod: 'qr',
        qrSessionId: null,
        checkoutSource: 'auto',
      })
    },
  })
}

describe('encuesta CSUQ: envío público', () => {
  it('cerrada → closed (por defecto la encuesta está cerrada)', async () => {
    const { app } = setup()
    expect(await app.isCsuqOpen()).toBe(false)
    const out = await app.submitCsuq({ studentCode: '8677', answers: ANSWERS })
    expect(out).toEqual({ status: 'closed', message: 'La encuesta no está disponible en este momento.' })
  })

  it('estados: not_registered, no_usage, ok y already_answered', async () => {
    const { app } = openSurvey()
    expect(await app.isCsuqOpen()).toBe(true)
    expect((await app.submitCsuq({ studentCode: '7799', answers: ANSWERS })).status).toBe('not_registered')
    expect((await app.submitCsuq({ studentCode: '9001', answers: ANSWERS })).status).toBe('no_usage')
    const ok = await app.submitCsuq({ studentCode: ' 8677 ', answers: ANSWERS, laboratoryId: IDS.labA, comment: '  Nada  ' })
    expect(ok).toEqual({ status: 'ok', message: 'Gracias, su respuesta quedó registrada.' })
    expect((await app.submitCsuq({ studentCode: '8677', answers: ANSWERS })).status).toBe('already_answered')
    expect(CSUQ_STATUS_MESSAGES.already_answered).toBe('Este código ya respondió la encuesta.')
  })

  it('datos inválidos → invalid sin llegar a guardar nada', async () => {
    const { app, store } = openSurvey()
    expect((await app.submitCsuq({ studentCode: 'abc', answers: ANSWERS })).status).toBe('invalid')
    expect((await app.submitCsuq({ studentCode: '8677', answers: ANSWERS.slice(0, 15) })).status).toBe('invalid')
    expect((await app.submitCsuq({ studentCode: '8677', answers: [...ANSWERS.slice(0, 15), 8] })).status).toBe('invalid')
    expect((await app.submitCsuq({ studentCode: '8677', answers: ANSWERS, comment: 'x'.repeat(1001) })).status).toBe('invalid')
    expect((await app.submitCsuq({ studentCode: '8677', answers: ANSWERS, laboratoryId: 'no-existe' })).status).toBe('invalid')
    expect(store.read().csuqResponses).toHaveLength(0)
  })

  it('el adaptador también valida (mismas reglas que el servidor)', async () => {
    const { ports } = openSurvey()
    expect(await ports.survey.submit({ studentCode: '8677', answers: [1, 2] })).toBe('invalid')
    expect(await ports.survey.submit({ studentCode: '12', answers: ANSWERS })).toBe('invalid')
  })

  it('sin exigir uso, un estudiante sin registros puede responder', async () => {
    const { app, store } = openSurvey({ requireUsage: false })
    expect((await app.submitCsuq({ studentCode: '9001', answers: ANSWERS, comment: '   ' })).status).toBe('ok')
    expect(store.read().csuqResponses[0]).toMatchObject({ usageCount: 0, comment: null, laboratoryId: null })
  })
})

describe('encuesta CSUQ: administración', () => {
  it('exige sesión iniciada', async () => {
    const { app } = openSurvey()
    await expect(app.getCsuqResults()).rejects.toThrow(/iniciar sesión/)
    await expect(app.updateCsuqSettings({ open: false })).rejects.toThrow(/iniciar sesión/)
  })

  it('resultados con puntajes, configuración y eliminación', async () => {
    const { app, clock } = openSurvey()
    await app.submitCsuq({ studentCode: '8677', answers: ANSWERS, laboratoryId: IDS.labA, comment: 'Más rápido' })
    await app.signIn(TECH.email, TECH.password)

    const res = await app.getCsuqResults()
    expect(res.settings).toMatchObject({ open: true, requireUsage: true })
    expect(res.rows).toHaveLength(1)
    const row = res.rows[0]
    expect(row).toMatchObject({
      studentCode: '8677',
      careerName: 'Ingeniería Mecánica',
      laboratoryCode: 'LAB-A',
      usageCount: 1,
      comment: 'Más rápido',
      answers: ANSWERS,
    })
    expect(row).not.toHaveProperty('studentName')
    // Uso: (1+2+3+2+1+2)/6 = 11/6; Info: (3+4+2+3+2+2)/6 = 16/6; Interfaz: (1+1)/2 = 1
    expect(row.scores.sysUse).toBeCloseTo(11 / 6, 10)
    expect(row.scores.infoQual).toBeCloseTo(16 / 6, 10)
    expect(row.scores.intQual).toBe(1)
    expect(row.scores.overall).toBeCloseTo(31 / 15, 10)
    expect(res.summary.responses).toBe(1)

    clock.advanceSeconds(60)
    const closed = await app.updateCsuqSettings({ open: false })
    expect(closed).toMatchObject({ open: false, requireUsage: true, updatedAt: clock.now().toISOString() })
    expect(await app.isCsuqOpen()).toBe(false)
    expect((await app.updateCsuqSettings({ requireUsage: false })).requireUsage).toBe(false)

    await app.deleteCsuqResponse(row.id)
    expect((await app.getCsuqResults()).rows).toHaveLength(0)
  })

  it('eliminar al estudiante elimina su respuesta', async () => {
    const { app, store } = openSurvey()
    await app.submitCsuq({ studentCode: '8677', answers: ANSWERS })
    await app.signIn(TECH.email, TECH.password)
    await app.deleteStudent(IDS.student1)
    expect(store.read().csuqResponses).toHaveLength(0)
  })
})

describe('encuesta CSUQ en modo demo', () => {
  it('abierta, exige uso y 9001 / 7310 ya tienen registros', async () => {
    const { ports } = createMemoryPorts({ initial: demoSeed(MONDAY_10AM), users: [DEMO_ADMIN], clock: new TestClock(MONDAY_10AM) })
    const app = createApplication(ports)
    expect(await app.isCsuqOpen()).toBe(true)
    expect((await app.submitCsuq({ studentCode: '8677', answers: ANSWERS })).status).toBe('no_usage')
    expect((await app.submitCsuq({ studentCode: '9001', answers: ANSWERS })).status).toBe('ok')
    expect((await app.submitCsuq({ studentCode: '7310', answers: ANSWERS })).status).toBe('ok')
    await app.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password)
    const res = await app.getCsuqResults()
    expect(res.rows.map((r) => r.usageCount)).toEqual([2, 2])
  })
})
