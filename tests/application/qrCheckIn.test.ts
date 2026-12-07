/**
 * Casos de uso del QR dinámico sobre los adaptadores in-memory
 * (que emulan el servidor: firma, ventana de tiempo, reglas e intentos).
 */
import { describe, expect, it } from 'vitest'
import { formatQrToken, parseQrToken, issueQrToken } from '@/domain/qrToken'
import { webCryptoHmacSha256 } from '@/infrastructure/crypto/hmac'
import { FIXED_SECRET, IDS, MONDAY_10AM, openSessionWithToken, setup, TECH } from '../helpers/fixtures'

const lastAttempt = (ctx: ReturnType<typeof setup>) => ctx.store.read().scanAttempts.at(-1)!

describe('abrir / cerrar sesión QR', () => {
  it('exige autenticación del técnico', async () => {
    const ctx = setup()
    await expect(ctx.app.openQrSession({ subjectId: IDS.subjectA })).rejects.toMatchObject({
      code: 'NOT_AUTHENTICATED',
    })
  })

  it('rechaza credenciales incorrectas', async () => {
    const ctx = setup()
    await expect(ctx.app.signIn(TECH.email, 'mala')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    expect(await ctx.app.getAuthSession()).toBeNull()
  })

  it('abre con rotación por defecto 30 s y cierre al fin de la franja', async () => {
    const ctx = setup()
    await ctx.app.signIn(TECH.email, TECH.password)
    const session = await ctx.app.openQrSession({ subjectId: IDS.subjectA })
    expect(session.rotationSeconds).toBe(30)
    expect(session.laboratoryId).toBe(IDS.labA)
    expect(session.closesAt).toBe(new Date(2026, 11, 7, 12, 0).toISOString())
    expect(session.openedBy).toBe(TECH.id)
    expect(session).not.toHaveProperty('secretHex')
    expect(await ctx.app.listActiveQrSessions()).toHaveLength(1)
  })

  it('valida la rotación (10–120 s) antes de llamar al servidor', async () => {
    const ctx = setup()
    await ctx.app.signIn(TECH.email, TECH.password)
    await expect(ctx.app.openQrSession({ subjectId: IDS.subjectA, rotationSeconds: 5 })).rejects.toMatchObject({
      code: 'INVALID_ROTATION_SECONDS',
    })
  })

  it('no abre fuera de hora de clase ni dos veces la misma asignatura', async () => {
    const ctx = setup()
    await ctx.app.signIn(TECH.email, TECH.password)
    await expect(ctx.app.openQrSession({ subjectId: IDS.subjectAfternoon })).rejects.toMatchObject({
      code: 'OUTSIDE_CLASS_HOURS',
    })
    await ctx.app.openQrSession({ subjectId: IDS.subjectA })
    await expect(ctx.app.openQrSession({ subjectId: IDS.subjectA })).rejects.toMatchObject({
      code: 'QR_SESSION_ALREADY_OPEN',
    })
  })

  it('getQrDisplay arma la URL /r?t= y la cuenta regresiva', async () => {
    const ctx = setup()
    const { display, session } = await openSessionWithToken(ctx)
    expect(display.url).toBe(`https://labs.test/r?t=${display.token}`)
    expect(display.secondsLeft).toBe(30) // 10:00:00 es inicio de paso
    expect(parseQrToken(display.token)?.sessionId).toBe(session.id)
    ctx.clock.advanceSeconds(12)
    expect((await ctx.app.getQrDisplay(session.id, 'https://labs.test')).secondsLeft).toBe(18)
  })
})

describe('escaneo con token', () => {
  it('token vigente → registro con método QR e intento valid', async () => {
    const ctx = setup()
    const { token, session } = await openSessionWithToken(ctx)
    ctx.clock.advanceSeconds(4)
    const out = await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    expect(out).toMatchObject({ ok: true, result: 'valid', tokenAgeSeconds: 4 })
    expect(out.checkIn).toMatchObject({ studentName: 'Ana Pérez', laboratoryName: 'Laboratorio A', subjectName: 'Metrología' })
    const record = ctx.store.read().records[0]
    expect(record).toMatchObject({ checkinMethod: 'qr', qrSessionId: session.id, studentId: IDS.student1 })
    expect(lastAttempt(ctx)).toMatchObject({ result: 'valid', tokenAgeSeconds: 4, studentId: IDS.student1 })
    expect((await ctx.app.getQrDisplay(session.id, 'x')).registeredCount).toBe(1)
  })

  it('token del paso anterior → aceptado (gracia)', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx)
    ctx.clock.advanceSeconds(45) // ya rotó una vez
    const out = await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    expect(out.result).toBe('valid')
    expect(out.tokenAgeSeconds).toBe(45)
  })

  it('token de hace dos pasos → expired, sin registro', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx)
    ctx.clock.advanceSeconds(61)
    const out = await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    expect(out).toMatchObject({ ok: false, result: 'expired', tokenAgeSeconds: 61 })
    expect(out.message).toMatch(/expiró/)
    expect(ctx.store.read().records).toHaveLength(0)
    expect(lastAttempt(ctx).result).toBe('expired')
  })

  it('firma falsificada → invalid (y se registra el intento)', async () => {
    const ctx = setup()
    const { token, session } = await openSessionWithToken(ctx)
    const parts = parseQrToken(token)!
    const forged = formatQrToken({ ...parts, signature: '0123456789abcdef' })
    const out = await ctx.app.scanCheckIn({ token: forged, studentCode: '8677' })
    expect(out).toMatchObject({ ok: false, result: 'invalid', reason: null })
    expect(lastAttempt(ctx)).toMatchObject({ result: 'invalid', detail: 'BAD_SIGNATURE', sessionId: session.id })
  })

  it('token firmado con otro secreto → invalid', async () => {
    const ctx = setup()
    const { session } = await openSessionWithToken(ctx)
    const step = parseQrToken((await ctx.app.getQrDisplay(session.id, 'x')).token)!.step
    const other = await issueQrToken(webCryptoHmacSha256, new Uint8Array(32).fill(9), session.id, step)
    expect((await ctx.app.scanCheckIn({ token: other, studentCode: '8677' })).result).toBe('invalid')
  })

  it('paso futuro correctamente firmado → invalid', async () => {
    const ctx = setup()
    const { session, token } = await openSessionWithToken(ctx)
    const step = parseQrToken(token)!.step + 3
    const future = await issueQrToken(webCryptoHmacSha256, FIXED_SECRET, session.id, step)
    expect((await ctx.app.scanCheckIn({ token: future, studentCode: '8677' })).result).toBe('invalid')
    expect(lastAttempt(ctx).detail).toBe('FUTURE_STEP')
  })

  it('token malformado → invalid sin sesión', async () => {
    const ctx = setup()
    await openSessionWithToken(ctx)
    const out = await ctx.app.scanCheckIn({ token: 'https://otro-sitio/r?t=hola', studentCode: '8677' })
    expect(out.result).toBe('invalid')
    expect(lastAttempt(ctx)).toMatchObject({ sessionId: null, detail: 'MALFORMED_TOKEN' })
  })

  it('sesión cerrada → session_closed', async () => {
    const ctx = setup()
    const { token, session } = await openSessionWithToken(ctx)
    await ctx.app.closeQrSession(session.id)
    const out = await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    expect(out.result).toBe('session_closed')
    expect((await ctx.app.getQrDisplay(session.id, 'x')).closed).toBe(true)
    expect(await ctx.app.listActiveQrSessions()).toHaveLength(0)
  })

  it('fin de la franja → session_closed', async () => {
    const ctx = setup({ start: new Date(2026, 11, 7, 11, 59, 30) })
    const { token } = await openSessionWithToken(ctx)
    ctx.clock.advanceSeconds(35)
    expect((await ctx.app.scanCheckIn({ token, studentCode: '8677' })).result).toBe('session_closed')
  })

  it('replay por el mismo estudiante → duplicate', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx)
    await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    const again = await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    expect(again.result).toBe('duplicate')
    expect(again.message).toMatch(/Ya registraste/)
    expect(ctx.store.read().records).toHaveLength(1)
  })

  it('replay incluso después de salir del laboratorio → duplicate (uno por sesión QR)', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx)
    const first = await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    expect(first.ok).toBe(true)
    await ctx.app.checkOut(ctx.store.read().records[0].id)
    expect((await ctx.app.scanCheckIn({ token, studentCode: '8677' })).result).toBe('duplicate')
    expect(lastAttempt(ctx).detail).toBe('ALREADY_REGISTERED_IN_SESSION')
  })

  it('ya activo en el mismo laboratorio por otro medio → duplicate', async () => {
    const ctx = setup()
    await ctx.app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    const { token } = await openSessionWithToken(ctx)
    expect((await ctx.app.scanCheckIn({ token, studentCode: '8677' })).result).toBe('duplicate')
  })

  it('laboratorio lleno → rule_rejected LAB_FULL', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx, IDS.subjectSmall)
    expect((await ctx.app.scanCheckIn({ token, studentCode: '8677' })).ok).toBe(true)
    const out = await ctx.app.scanCheckIn({ token, studentCode: '9001' })
    expect(out).toMatchObject({ ok: false, result: 'rule_rejected', reason: 'LAB_FULL' })
    expect(out.message).toMatch(/capacidad/)
  })

  it('sin período activo → rule_rejected NO_ACTIVE_PERIOD', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx)
    ctx.store.write((db) => {
      db.periods[0].isActive = false
    })
    const out = await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    expect(out).toMatchObject({ result: 'rule_rejected', reason: 'NO_ACTIVE_PERIOD' })
  })

  it('código con formato inválido → rule_rejected INVALID_STUDENT_CODE', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx)
    expect((await ctx.app.scanCheckIn({ token, studentCode: '12' })).reason).toBe('INVALID_STUDENT_CODE')
  })

  it('estudiante nuevo: primero pide datos, luego crea la ficha y registra', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx)
    const ask = await ctx.app.scanCheckIn({ token, studentCode: '5555' })
    expect(ask).toMatchObject({ ok: false, result: 'rule_rejected', reason: 'STUDENT_NOT_REGISTERED' })
    expect(await ctx.ports.students.findByCode('5555')).toBeNull()

    const out = await ctx.app.scanCheckIn({
      token,
      studentCode: '5555',
      firstName: '  Eva ',
      lastName: 'Ríos',
      careerId: IDS.career,
    })
    expect(out.ok).toBe(true)
    const student = await ctx.ports.students.findByCode('5555')
    expect(student).toMatchObject({ firstName: 'Eva', lastName: 'Ríos', careerId: IDS.career })
    expect(lastAttempt(ctx).studentId).toBe(student!.id)
  })

  it('ATOMICIDAD: si el primer ingreso falla, la ficha del estudiante no queda creada', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx, IDS.subjectSmall)
    await ctx.app.scanCheckIn({ token, studentCode: '8677' }) // llena el laboratorio (cupo 1)
    const before = ctx.store.read().students.length
    const out = await ctx.app.scanCheckIn({ token, studentCode: '5555', firstName: 'Eva', lastName: 'Ríos' })
    expect(out.reason).toBe('LAB_FULL')
    expect(ctx.store.read().students).toHaveLength(before)
    expect(await ctx.ports.students.findByCode('5555')).toBeNull()
    expect(lastAttempt(ctx).studentId).toBeNull()
  })

  it('el escaneo no requiere sesión iniciada (estudiante anónimo)', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx)
    await ctx.app.signOut()
    expect((await ctx.app.scanCheckIn({ token, studentCode: '8677' })).ok).toBe(true)
  })
})

describe('indicadores QR', () => {
  it('cuenta sesiones, intentos, porcentajes y mediana de edad', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx, IDS.subjectA, 30)
    ctx.clock.advanceSeconds(10)
    await ctx.app.scanCheckIn({ token, studentCode: '8677' }) // valid, edad 10
    await ctx.app.scanCheckIn({ token, studentCode: '8677' }) // duplicate
    await ctx.app.scanCheckIn({ token: 'basura', studentCode: '9001' }) // invalid
    await ctx.app.scanCheckIn({ token, studentCode: '7777' }) // aviso de primer registro (no cuenta)
    ctx.clock.advanceSeconds(60)
    await ctx.app.scanCheckIn({ token, studentCode: '9001' }) // expired, edad 70

    const stats = await ctx.app.getQrStats({
      from: new Date(MONDAY_10AM.getTime() - 3_600_000).toISOString(),
      to: new Date(MONDAY_10AM.getTime() + 3_600_000).toISOString(),
    })
    expect(stats.sessionsOpened).toBe(1)
    expect(stats.attempts).toBe(4)
    expect(stats.registrationPrompts).toBe(1)
    expect(stats.percent).toMatchObject({ valid: 25, duplicate: 25, invalid: 25, expired: 25 })
    expect(stats.medianTokenAgeValid).toBe(10)
    expect(stats.rotationSeconds).toEqual({ values: [30], average: 30 })
    // Cobertura por sesión: 1 registrado de 27 matriculados (Metrología · PAO 1 · P1)
    expect(stats.sessions).toHaveLength(1)
    expect(stats.sessions[0]).toMatchObject({
      subjectLabel: 'Metrología · PAO 1 · P1',
      registered: 1,
      enrolled: 27,
      coveragePercent: 3.7,
    })
  })

  it('cobertura nula si la asignatura no informa matriculados', async () => {
    const ctx = setup()
    const { token } = await openSessionWithToken(ctx, IDS.subjectSmall)
    await ctx.app.scanCheckIn({ token, studentCode: '8677' })
    const stats = await ctx.app.getQrStats({ from: '2026-12-01T00:00:00Z', to: '2026-12-31T00:00:00Z' })
    expect(stats.sessions[0]).toMatchObject({ registered: 1, enrolled: null, coveragePercent: null })
  })

  it('los indicadores requieren autenticación', async () => {
    const ctx = setup()
    await expect(ctx.app.getQrStats({ from: '2026-01-01', to: '2027-01-01' })).rejects.toMatchObject({
      code: 'NOT_AUTHENTICATED',
    })
  })
})

describe('registro asistido y primera vez', () => {
  it('el registro asistido marca el método «assisted»', async () => {
    const ctx = setup()
    const { record } = await ctx.app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA, checkinMethod: 'assisted' })
    expect(record.checkinMethod).toBe('assisted')
    const [view] = await ctx.app.getSessionsReport({})
    expect(view.checkinMethod).toBe('assisted')
  })

  it('primera vez (kiosko): si el ingreso falla, no queda la ficha creada', async () => {
    const ctx = setup()
    await ctx.app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectSmall })
    await expect(
      ctx.app.registerFirstTime({ studentCode: '5555', firstName: 'Eva', lastName: 'Ríos', subjectId: IDS.subjectSmall }),
    ).rejects.toMatchObject({ code: 'LAB_FULL' })
    expect(await ctx.ports.students.findByCode('5555')).toBeNull()
  })

  it('el cierre automático marca checkoutSource = auto; el del monitor, admin', async () => {
    const ctx = setup()
    const a = await ctx.app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    const b = await ctx.app.quickCheckIn({ studentCode: '9001', subjectId: IDS.subjectA })
    await ctx.app.checkOut(b.record.id)
    ctx.clock.set(new Date(2026, 11, 7, 13, 0))
    await ctx.app.closeExpiredSessions()
    const views = await ctx.app.getSessionsReport({})
    expect(views.find((v) => v.id === a.record.id)?.checkoutSource).toBe('auto')
    expect(views.find((v) => v.id === b.record.id)?.checkoutSource).toBe('admin')
  })
})
