import { describe, expect, it } from 'vitest'
import { isValidEnrolled, subjectLabel } from '@/domain/catalog'
import { IDS, setup } from '../helpers/fixtures'

describe('etiqueta de asignatura (nombre · PAO · paralelo)', () => {
  it('distingue asignaturas con el mismo nombre', () => {
    expect(subjectLabel({ name: 'Fundamentos de Programación', level: 1, parallel: '1' })).toBe(
      'Fundamentos de Programación · PAO 1 · P1',
    )
    expect(subjectLabel({ name: 'Fundamentos de Programación', level: 3, parallel: '1' })).toBe(
      'Fundamentos de Programación · PAO 3 · P1',
    )
  })

  it('tolera PAO o paralelo desconocidos', () => {
    expect(subjectLabel({ name: 'MEF', level: null, parallel: null })).toBe('MEF')
    expect(subjectLabel({ name: 'Fundamentos de Programación', level: null, parallel: '2' })).toBe(
      'Fundamentos de Programación · P2',
    )
    expect(subjectLabel({ name: 'Estadística', level: 5, parallel: '  ' })).toBe('Estadística · PAO 5')
    expect(subjectLabel(null)).toBe('—')
  })

  it('matriculados: entero ≥ 0 o null', () => {
    expect(isValidEnrolled(null)).toBe(true)
    expect(isValidEnrolled(0)).toBe(true)
    expect(isValidEnrolled(27)).toBe(true)
    expect(isValidEnrolled(-1)).toBe(false)
    expect(isValidEnrolled(2.5)).toBe(false)
  })
})

describe('asignaturas con PAO, paralelo y matriculados', () => {
  it('se crean, editan y aparecen en reportes y monitor con la etiqueta', async () => {
    const { app } = setup()
    const created = await app.createSubject({
      name: 'Programación', careerId: IDS.career, laboratoryId: IDS.labB,
      schedule: [{ day: 1, startTime: '09:00', endTime: '12:00' }], level: 2, parallel: '2', enrolled: 15,
    })
    expect(created).toMatchObject({ level: 2, parallel: '2', enrolled: 15 })
    const updated = await app.updateSubject({ ...created, careerId: IDS.career, laboratoryId: IDS.labB, parallel: '1', enrolled: 16 })
    expect(updated).toMatchObject({ level: 2, parallel: '1', enrolled: 16 })

    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    const [session] = await app.getSessionsReport({})
    expect(session.subjectLabel).toBe('Metrología · PAO 1 · P1')
    const report = await app.getAttendanceReport({ periodId: IDS.period, subjectId: IDS.subjectA, date: '2026-12-07' })
    expect(report?.subject).toBe('Metrología · PAO 1 · P1')
    const week = await app.getWeekSchedule('2026-12-07')
    const names = week.labs.flatMap((l) => l.classes.map((c) => c.subjectName))
    expect(names).toContain('Seminario')
    expect(names).toContain('Programación · PAO 2 · P1')
  })
})
