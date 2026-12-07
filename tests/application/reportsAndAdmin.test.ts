/**
 * Casos de uso existentes de reportes, calendario y administración
 * (cobertura de la capa de aplicación sobre los adaptadores in-memory).
 */
import { describe, expect, it } from 'vitest'
import { formatDuration, sessionDurationMinutes } from '@/domain/usageRecord'
import { addDays, mondayOf, weekDates, fromIsoDate, toIsoDate } from '@/domain/week'
import { IDS, setup } from '../helpers/fixtures'

describe('reportes de asistencia', () => {
  it('reporte de un día con encabezado autocompletado y filas por apellido', async () => {
    const { app } = setup()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    await app.quickCheckIn({ studentCode: '9001', subjectId: IDS.subjectA })
    const report = await app.getAttendanceReport({ periodId: IDS.period, subjectId: IDS.subjectA, date: '2026-12-07' })
    expect(report).toMatchObject({
      subject: 'Metrología · PAO 1 · P1',
      teacher: 'Ing. Docente Prueba',
      laboratory: 'Laboratorio A',
      career: 'Ingeniería Mecánica',
    })
    expect(report!.rows.map((r) => r.lastName)).toEqual(['Mora', 'Pérez'])
    expect(await app.getAttendanceReport({ periodId: IDS.period, subjectId: 'x', date: '2026-12-07' })).toBeNull()
  })

  it('asistencia de todo el período agrupada por fecha', async () => {
    const { app, clock } = setup()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    clock.set(new Date(2026, 11, 14, 10, 0))
    await app.closeExpiredSessions()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    await app.quickCheckIn({ studentCode: '9001', subjectId: IDS.subjectA })
    const period = await app.getPeriodAttendance({ periodId: IDS.period, subjectId: IDS.subjectA })
    expect(period?.totalClasses).toBe(2)
    expect(period?.totalAttendances).toBe(3)
    expect(period?.days.map((d) => d.attendanceDate)).toEqual(['2026-12-07', '2026-12-14'])
    expect(await app.getPeriodAttendance({ periodId: IDS.period, subjectId: 'x' })).toBeNull()
  })
})

describe('calendario semanal', () => {
  it('cruza horarios con fechas y adjunta suspensiones y notas', async () => {
    const { app } = setup()
    await app.addClassNote({ subjectId: IDS.subjectA, date: '2026-12-07', type: 'cancelled', note: 'Feriado' })
    const note = await app.addClassNote({ subjectId: IDS.subjectA, date: '2026-12-07', type: 'note', note: 'Traer calibrador' })
    const week = await app.getWeekSchedule('2026-12-09')
    expect(week.monday).toBe('2026-12-07')
    const labA = week.labs.find((l) => l.laboratory.id === IDS.labA)!
    const metro = labA.classes.find((c) => c.subjectId === IDS.subjectA)!
    expect(metro.cancelled?.note).toBe('Feriado')
    expect(metro.notes).toHaveLength(1)
    expect(labA.classes.map((c) => c.startTime)).toEqual(['09:00', '14:00'])
    await app.removeClassNote(note.id)
    const again = await app.getWeekSchedule('2026-12-07')
    expect(again.labs.find((l) => l.laboratory.id === IDS.labA)!.classes[0].notes).toHaveLength(0)
  })
})

describe('administración (pasarelas a los puertos)', () => {
  it('períodos, laboratorios, asignaturas, docentes y estudiantes', async () => {
    const { app } = setup()
    const period = await app.createPeriod({ name: 'Nuevo', startDate: '2027-03-01', endDate: '2027-07-31' })
    await app.activatePeriod(period.id)
    expect((await app.getActivePeriod())?.id).toBe(period.id)
    expect(await app.listPeriods()).toHaveLength(2)

    const lab = await app.createLaboratory({ code: 'LAB-N', name: 'Nuevo lab', capacity: 10 })
    await app.updateLaboratory({ ...lab, capacity: 12 })
    await app.setLaboratoryActive(lab.id, false)
    expect((await app.listLaboratories()).find((l) => l.id === lab.id)).toMatchObject({ capacity: 12, isActive: false })

    const subject = await app.createSubject({ name: 'Nueva', careerId: IDS.career, laboratoryId: lab.id, schedule: [] })
    await app.updateSubject({ ...subject, name: 'Renombrada', careerId: IDS.career, laboratoryId: lab.id })
    const teacher = await app.createTeacher({ fullName: 'Doc', subjectIds: [subject.id] })
    expect((await app.listSubjects()).find((s) => s.id === subject.id)?.teacherId).toBe(teacher.id)
    await app.updateTeacher({ id: teacher.id, fullName: 'Doc 2', subjectIds: [] })
    expect((await app.listSubjects()).find((s) => s.id === subject.id)?.teacherId).toBeNull()
    await app.deleteTeacher(teacher.id)
    await app.deleteSubject(subject.id)
    await app.deleteLaboratory(lab.id)
    await app.deletePeriod(period.id)

    expect(await app.listCareers()).toHaveLength(1)
    expect(await app.listTeachers()).toHaveLength(1)
    expect((await app.searchStudents('pér')).map((s) => s.studentCode)).toEqual(['8677'])
    expect(await app.listStudents()).toHaveLength(2)
    await app.deleteStudent(IDS.student2)
    expect(await app.listStudents()).toHaveLength(1)
  })

  it('no se puede eliminar un laboratorio con registros', async () => {
    const { app } = setup()
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    await expect(app.deleteLaboratory(IDS.labA)).rejects.toThrow(/registros de uso/)
  })

  it('suscripción a cambios en tiempo real (puerto de eventos)', async () => {
    const { app } = setup()
    let calls = 0
    const unsubscribe = app.subscribeToSessions(() => calls++)
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    unsubscribe()
    await app.quickCheckIn({ studentCode: '9001', subjectId: IDS.subjectA })
    expect(calls).toBe(1)
  })
})

describe('utilidades de dominio', () => {
  it('duración de sesión y formato', () => {
    expect(sessionDurationMinutes({ checkInAt: '2026-12-07T10:00:00Z', checkOutAt: '2026-12-07T11:35:00Z' })).toBe(95)
    expect(sessionDurationMinutes({ checkInAt: '2026-12-07T10:00:00Z', checkOutAt: null }, new Date('2026-12-07T10:20:00Z'))).toBe(20)
    expect(formatDuration(95)).toBe('1h 35m')
    expect(formatDuration(20)).toBe('20 min')
  })

  it('semana laboral', () => {
    expect(mondayOf('2026-12-13')).toBe('2026-12-07')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(weekDates('2026-12-07').map((d) => d.date)).toEqual([
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11',
    ])
    expect(toIsoDate(fromIsoDate('2026-02-28'))).toBe('2026-02-28')
  })
})
