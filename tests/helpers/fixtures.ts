/**
 * Datos de prueba y reloj controlable para las pruebas de casos de uso
 * sobre los adaptadores in-memory.
 */
import type { Clock } from '@/application/ports'
import { createApplication } from '@/application'
import { createMemoryPorts, emptyState, type MemoryState } from '@/infrastructure/memory'

/** Reloj de prueba: el tiempo solo avanza cuando la prueba lo pide. */
export class TestClock implements Clock {
  private t: number
  constructor(start: Date) {
    this.t = start.getTime()
  }
  now(): Date {
    return new Date(this.t)
  }
  set(date: Date): void {
    this.t = date.getTime()
  }
  advanceSeconds(seconds: number): void {
    this.t += seconds * 1000
  }
}

/** Lunes 7 de diciembre de 2026, 10:00 (hora local): hay clase de 09:00 a 12:00. */
export const MONDAY_10AM = new Date(2026, 11, 7, 10, 0, 0)

export const IDS = {
  period: '00000000-0000-4000-8000-000000000001',
  career: '00000000-0000-4000-8000-000000000002',
  teacher: '00000000-0000-4000-8000-000000000003',
  labA: '00000000-0000-4000-8000-0000000000a1',
  labB: '00000000-0000-4000-8000-0000000000b1',
  labSmall: '00000000-0000-4000-8000-0000000000c1',
  subjectA: '00000000-0000-4000-8000-0000000000a2',
  subjectB: '00000000-0000-4000-8000-0000000000b2',
  subjectSmall: '00000000-0000-4000-8000-0000000000c2',
  subjectAfternoon: '00000000-0000-4000-8000-0000000000d2',
  student1: '00000000-0000-4000-8000-000000000101',
  student2: '00000000-0000-4000-8000-000000000102',
}

export function baseState(): MemoryState {
  const morning = [{ day: 1, startTime: '09:00', endTime: '12:00' }]
  return {
    ...emptyState(),
    periods: [
      {
        id: IDS.period,
        name: 'Septiembre 2026 - Febrero 2027',
        startDate: '2026-09-01',
        endDate: '2027-02-28',
        isActive: true,
      },
    ],
    careers: [{ id: IDS.career, name: 'Ingeniería Mecánica' }],
    teachers: [{ id: IDS.teacher, fullName: 'Ing. Docente Prueba', email: null }],
    laboratories: [
      { id: IDS.labA, code: 'LAB-A', name: 'Laboratorio A', location: null, capacity: 30, isActive: true },
      { id: IDS.labB, code: 'LAB-B', name: 'Laboratorio B', location: null, capacity: 30, isActive: true },
      { id: IDS.labSmall, code: 'LAB-S', name: 'Laboratorio Pequeño', location: null, capacity: 1, isActive: true },
    ],
    subjects: [
      { id: IDS.subjectA, name: 'Metrología', careerId: IDS.career, laboratoryId: IDS.labA, teacherId: IDS.teacher, schedule: morning, level: 1, parallel: '1', enrolled: 27 },
      { id: IDS.subjectB, name: 'Hidráulica', careerId: IDS.career, laboratoryId: IDS.labB, teacherId: IDS.teacher, schedule: morning, level: 2, parallel: '1', enrolled: 15 },
      { id: IDS.subjectSmall, name: 'Seminario', careerId: IDS.career, laboratoryId: IDS.labSmall, teacherId: null, schedule: morning, level: null, parallel: null, enrolled: null },
      {
        id: IDS.subjectAfternoon,
        name: 'Control',
        careerId: IDS.career,
        laboratoryId: IDS.labA,
        teacherId: null,
        schedule: [{ day: 1, startTime: '14:00', endTime: '16:00' }],
        level: 3,
        parallel: '2',
        enrolled: 20,
      },
    ],
    students: [
      { id: IDS.student1, studentCode: '8677', firstName: 'Ana', lastName: 'Pérez', careerId: IDS.career, createdAt: '2026-09-01T00:00:00.000Z' },
      { id: IDS.student2, studentCode: '9001', firstName: 'Luis', lastName: 'Mora', careerId: IDS.career, createdAt: '2026-09-01T00:00:00.000Z' },
    ],
  }
}

export const TECH = { id: '00000000-0000-4000-8000-00000000aaaa', email: 'tecnico@prueba.local', password: 'clave-segura' }

/** Secreto fijo para que las pruebas sean reproducibles. */
export const FIXED_SECRET = new Uint8Array(32).map((_, i) => i)

export function setup(options: { start?: Date; mutate?: (s: MemoryState) => void } = {}) {
  const clock = new TestClock(options.start ?? MONDAY_10AM)
  const initial = baseState()
  options.mutate?.(initial)
  const { ports, store } = createMemoryPorts({
    initial,
    clock,
    users: [TECH],
    randomSecret: () => FIXED_SECRET,
  })
  const app = createApplication(ports)
  return { clock, ports, store, app }
}

/** Inicia sesión como técnico, abre una sesión QR y devuelve el token vigente. */
export async function openSessionWithToken(
  ctx: ReturnType<typeof setup>,
  subjectId = IDS.subjectA,
  rotationSeconds = 30,
) {
  await ctx.app.signIn(TECH.email, TECH.password)
  const session = await ctx.app.openQrSession({ subjectId, rotationSeconds })
  const display = await ctx.app.getQrDisplay(session.id, 'https://labs.test')
  return { session, display, token: display.token as string }
}
