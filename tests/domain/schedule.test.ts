import { describe, expect, it } from 'vitest'
import {
  formatSchedule,
  isValidSlot,
  SCHEDULE_END,
  SCHEDULE_HOURS,
  SCHEDULE_START,
  slotEndAt,
  slotInProgress,
} from '@/domain/schedule'
import { IDS, setup } from '../helpers/fixtures'

const slot = (startTime: string, endTime: string, day = 2) => ({ day, startTime, endTime })

describe('ventana horaria 07:00–20:00', () => {
  it('las horas de los selectores van de 07:00 a 20:00', () => {
    expect(SCHEDULE_START).toBe('07:00')
    expect(SCHEDULE_END).toBe('20:00')
    expect(SCHEDULE_HOURS[0]).toBe('07:00')
    expect(SCHEDULE_HOURS.at(-1)).toBe('20:00')
    expect(SCHEDULE_HOURS).toHaveLength(14)
  })

  it.each([
    ['07:00', '09:00', true],
    ['17:00', '19:00', true],
    ['18:00', '20:00', true],
    ['19:00', '20:00', true],
    ['06:00', '08:00', false],
    ['19:00', '20:30', false],
    ['20:00', '21:00', false],
    ['19:00', '19:00', false],
    ['19:00', '18:00', false],
  ])('franja %s–%s válida = %s', (start, end, ok) => {
    expect(isValidSlot(slot(start, end))).toBe(ok)
  })

  it('sábado/domingo no se admiten en el formulario', () => {
    expect(isValidSlot(slot('09:00', '11:00', 6))).toBe(false)
    expect(formatSchedule([slot('17:00', '19:00')])).toBe('Mar 17:00–19:00')
  })

  it('una clase de 17:00 a 19:00 está en curso a las 18:59 y no a las 19:00', () => {
    const s = [slot('17:00', '19:00')]
    expect(slotInProgress(s, new Date(2026, 11, 8, 18, 59))).not.toBeNull()
    expect(slotInProgress(s, new Date(2026, 11, 8, 19, 0))).toBeNull()
    expect(slotEndAt(s[0], new Date(2026, 11, 8, 18, 0)).getHours()).toBe(19)
  })
})

describe('registro y cierre automático después de las 18:00', () => {
  it('registra a las 18:30 y el cierre automático usa las 19:00', async () => {
    const { app, clock, ports } = setup({
      start: new Date(2026, 11, 8, 18, 30),
      mutate: (s) => {
        s.subjects[0].schedule = [slot('17:00', '19:00')]
      },
    })
    await app.quickCheckIn({ studentCode: '8677', subjectId: IDS.subjectA })
    clock.set(new Date(2026, 11, 8, 19, 5))
    expect(await app.closeExpiredSessions()).toBe(1)
    const [s] = await ports.records.listSessions({})
    expect(s.checkOutAt).toBe(new Date(2026, 11, 8, 19, 0).toISOString())
    await expect(app.quickCheckIn({ studentCode: '9001', subjectId: IDS.subjectA })).rejects.toMatchObject({
      code: 'OUTSIDE_CLASS_HOURS',
    })
  })
})
