/**
 * Pruebas de la regla compartida de ingreso (checkInStudent) a través de
 * los tres flujos existentes: registro rápido, primera vez y otro laboratorio.
 */
import { describe, expect, it } from 'vitest'
import { IDS, MONDAY_10AM, setup } from '../helpers/fixtures'

describe('regla compartida de ingreso', () => {
  it('registra el ingreso derivando laboratorio, docente y período de la asignatura', async () => {
    const { app } = setup()
    const { student, record } = await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    expect(student.id).toBe(IDS.student1)
    expect(record.laboratoryId).toBe(IDS.labA)
    expect(record.teacherId).toBe(IDS.teacher)
    expect(record.periodId).toBe(IDS.period)
    expect(record.checkInAt).toBe(MONDAY_10AM.toISOString())
    expect(record.checkOutAt).toBeNull()
  })

  it('rechaza si no hay período activo', async () => {
    const { app } = setup({ mutate: (s) => (s.periods[0].isActive = false) })
    await expect(app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })).rejects.toMatchObject({
      code: 'NO_ACTIVE_PERIOD',
    })
  })

  it('rechaza una asignatura inexistente o sin laboratorio', async () => {
    const { app } = setup({ mutate: (s) => (s.subjects[1].laboratoryId = null) })
    await expect(app.quickCheckIn({ studentCode: '8677', subjectId: 'no-existe' })).rejects.toMatchObject({
      code: 'SUBJECT_NOT_FOUND',
    })
    await expect(app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectB })).rejects.toMatchObject({
      code: 'SUBJECT_WITHOUT_LAB',
    })
  })

  it('rechaza fuera de la hora de clase y acepta 15 min antes del inicio', async () => {
    const { app, clock } = setup()
    await expect(
      app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectAfternoon }),
    ).rejects.toMatchObject({ code: 'OUTSIDE_CLASS_HOURS' })

    clock.set(new Date(2026, 11, 7, 13, 46))
    const { record } = await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectAfternoon })
    expect(record.subjectId).toBe(IDS.subjectAfternoon)
  })

  it('rechaza si la clase de hoy fue suspendida', async () => {
    const { app } = setup({
      mutate: (s) =>
        s.classNotes.push({
          id: 'n1',
          subjectId: IDS.subjectA,
          date: '2026-12-07',
          type: 'cancelled',
          note: 'Feriado',
          createdAt: '2026-12-01T00:00:00Z',
        }),
    })
    await expect(app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })).rejects.toMatchObject({
      code: 'CLASS_CANCELLED',
    })
  })

  it('rechaza un laboratorio cerrado', async () => {
    const { app } = setup({ mutate: (s) => (s.laboratories[0].isActive = false) })
    await expect(app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })).rejects.toMatchObject({
      code: 'LAB_INACTIVE',
    })
  })

  it('rechaza cuando el laboratorio está lleno', async () => {
    const { app } = setup()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectSmall })
    await expect(app.quickCheckIn({ studentCode: '9001', subjectId: IDS.subjectSmall })).rejects.toMatchObject({
      code: 'LAB_FULL',
    })
  })

  it('nunca permite dos sesiones activas en el mismo laboratorio', async () => {
    const { app } = setup()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    await expect(
      app.registerAdditionalLab({ studentCode: '8677', subjectId: IDS.subjectA }),
    ).rejects.toMatchObject({ code: 'ALREADY_IN_LAB' })
  })

  it('el registro rápido no permite una segunda sesión; «otro laboratorio» sí', async () => {
    const { app } = setup()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    await expect(app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectB })).rejects.toMatchObject({
      code: 'DUPLICATE_ACTIVE_SESSION',
    })
    const { record } = await app.registerAdditionalLab({ studentCode: '8677', subjectId: IDS.subjectB })
    expect(record.laboratoryId).toBe(IDS.labB)
  })

  it('valida el formato del código y la existencia del estudiante', async () => {
    const { app } = setup()
    await expect(app.quickCheckIn({ studentCode: '12', subjectId: IDS.subjectA })).rejects.toMatchObject({
      code: 'INVALID_STUDENT_CODE',
    })
    await expect(app.quickCheckIn({ studentCode: '1234', subjectId: IDS.subjectA })).rejects.toMatchObject({
      code: 'STUDENT_NOT_FOUND',
    })
  })

  it('primera vez crea al estudiante y registra el ingreso; rechaza si ya existe', async () => {
    const { app, ports } = setup()
    const { student } = await app.registerFirstTime({
      studentCode: '5555',
      firstName: ' Eva ',
      lastName: 'Ríos',
      careerId: IDS.career,
      subjectId: IDS.subjectA,
    })
    expect(student.firstName).toBe('Eva')
    expect(await ports.students.findByCode('5555')).not.toBeNull()
    await expect(
      app.registerFirstTime({ studentCode: '8677', firstName: 'X', lastName: 'Y', subjectId: IDS.subjectA }),
    ).rejects.toMatchObject({ code: 'STUDENT_ALREADY_EXISTS' })
  })

  it('lookupStudent devuelve las asignaturas en las que ya se registró', async () => {
    const { app } = setup()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    const lookup = await app.lookupStudent('8677')
    expect(lookup.enrolledSubjectIds).toEqual([IDS.subjectA])
  })
})

describe('cierre automático de sesiones vencidas', () => {
  it('cierra con la hora de fin de la franja, no con la hora actual', async () => {
    const { app, clock, ports } = setup()
    const { record } = await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    expect(await app.closeExpiredSessions()).toBe(0)

    clock.set(new Date(2026, 11, 7, 12, 30))
    expect(await app.closeExpiredSessions()).toBe(1)
    const [session] = await ports.records.listSessions({})
    expect(session.id).toBe(record.id)
    expect(session.checkOutAt).toBe(new Date(2026, 11, 7, 12, 0).toISOString())
  })

  it('checkOut usa la hora del reloj', async () => {
    const { app, clock, ports } = setup()
    const { record } = await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    clock.advanceSeconds(600)
    await app.checkOut(record.id)
    const [session] = await ports.records.listSessions({})
    expect(session.checkOutAt).toBe(clock.now().toISOString())
  })
})

describe('lecturas', () => {
  it('monitor y panel reflejan las sesiones activas', async () => {
    const { app } = setup()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    const monitor = await app.getMonitorData()
    expect(monitor.sessions).toHaveLength(1)
    expect(monitor.occupancy.find((o) => o.laboratory.id === IDS.labA)?.active).toBe(1)
    const stats = await app.getDashboardStats()
    expect(stats.activeNow).toBe(1)
    expect(stats.totalStudents).toBe(2)
  })
})
