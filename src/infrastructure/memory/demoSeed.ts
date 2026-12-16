/**
 * Catálogo de demostración (VITE_DEMO_MODE=true):
 *   - los 6 laboratorios de cómputo y las 28 asignaturas del catálogo real
 *     (mismos nombres, PAO, paralelos, matriculados y horarios), con
 *     docentes y estudiantes FICTICIOS (ver demoCatalog.ts, generado);
 *   - un período activo que incluye la fecha de hoy;
 *   - TRUCO DE DEMO: en cada laboratorio, la primera asignatura con horario
 *     tiene clase TODO el día, todos los días, para que se pueda abrir una
 *     sesión QR o registrar a cualquier hora. Las demás conservan su
 *     horario real;
 *   - encuesta CSUQ ABIERTA y exigiendo registros de uso: los estudiantes
 *     9001 y 7310 traen dos usos pasados (ya cerrados) para poder
 *     responderla; los demás deben registrarse primero.
 */
import type { Subject } from '@/domain/catalog'
import type { ScheduleSlot } from '@/domain/schedule'
import { addDays, toIsoDate } from '@/domain/week'
import type { UsageRecord } from '@/domain/usageRecord'
import { emptyState, type MemoryState } from './store'
import { DEMO_CAPACITY, DEMO_EXTRA_TEACHERS, DEMO_LABS, DEMO_SUBJECTS } from './demoCatalog'

export const DEMO_ADMIN = {
  id: 'de000000-0000-4000-8000-00000000ad01',
  email: 'admin@demo.local',
  password: 'demo1234',
}

const id = (prefix: number, n: number) =>
  `de000000-0000-4000-8000-${prefix.toString().padStart(4, '0')}${n.toString().padStart(8, '0')}`

/** Todo el día, los 7 días (solo para la demo: el formulario real limita a L–V 07–20). */
export const ALL_DAY: ScheduleSlot[] = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
  day,
  startTime: '00:00',
  endTime: '24:00',
}))

export function demoSeed(today: Date = new Date()): MemoryState {
  const iso = toIsoDate(today)

  const careerNames = [...new Set(DEMO_LABS.map((l) => l.career))]
  const careers = careerNames.map((name, i) => ({ id: id(1, i + 1), name }))
  const careerId = (name: string) => careers.find((c) => c.name === name)?.id ?? null

  const laboratories = DEMO_LABS.map((l, i) => ({
    id: id(2, i + 1),
    code: l.code,
    name: l.name,
    location: 'Facultad de Mecánica',
    capacity: DEMO_CAPACITY,
    isActive: true,
  }))
  const lab = (code: string) => laboratories.find((l) => l.code === code)!

  const teacherNames = [...new Set([...DEMO_SUBJECTS.map((s) => s.teacher), ...DEMO_EXTRA_TEACHERS])]
  const teachers = teacherNames.map((fullName, i) => ({ id: id(3, i + 1), fullName, email: null }))
  const teacherId = (name: string) => teachers.find((t) => t.fullName === name)?.id ?? null

  const alwaysOn = new Set<number>()
  for (const l of DEMO_LABS) {
    const first = DEMO_SUBJECTS.findIndex((s) => s.lab === l.code && s.schedule.length > 0)
    if (first >= 0) alwaysOn.add(first)
  }

  const subjects: Subject[] = DEMO_SUBJECTS.map((s, i) => ({
    id: id(4, i + 1),
    name: s.name,
    careerId: careerId(DEMO_LABS.find((l) => l.code === s.lab)!.career),
    laboratoryId: lab(s.lab).id,
    teacherId: teacherId(s.teacher),
    schedule: alwaysOn.has(i) ? ALL_DAY : s.schedule,
    level: s.level,
    parallel: s.parallel,
    enrolled: s.enrolled,
  }))

  const students = [
    { studentCode: '8677', firstName: 'Ana Lucía', lastName: 'Pérez Guamán', career: 0 },
    { studentCode: '9001', firstName: 'Luis Andrés', lastName: 'Mora Cando', career: 0 },
    { studentCode: '9002', firstName: 'Eva María', lastName: 'Ríos Yépez', career: 1 },
    { studentCode: '7310', firstName: 'Diego', lastName: 'Salazar Ortiz', career: 3 },
    { studentCode: '6521', firstName: 'Paula', lastName: 'Vinueza Lara', career: 2 },
  ].map((s, i) => ({
    id: id(5, i + 1),
    studentCode: s.studentCode,
    firstName: s.firstName,
    lastName: s.lastName,
    careerId: careers[s.career]?.id ?? null,
    createdAt: `${addDays(iso, -30)}T12:00:00.000Z`,
  }))

  // Usos pasados (cerrados) para la encuesta CSUQ
  const firstSubject = subjects[0]
  const pastUse = (n: number, studentCode: string, daysAgo: number): UsageRecord => {
    const day = addDays(iso, -daysAgo)
    return {
      id: id(7, n),
      studentId: students.find((s) => s.studentCode === studentCode)!.id,
      laboratoryId: firstSubject.laboratoryId!,
      subjectId: firstSubject.id,
      teacherId: firstSubject.teacherId,
      periodId: id(6, 1),
      checkInAt: `${day}T13:00:00.000Z`,
      checkOutAt: `${day}T15:00:00.000Z`,
      checkinMethod: 'manual',
      qrSessionId: null,
      checkoutSource: 'manual',
    }
  }
  const records = [pastUse(1, '9001', 7), pastUse(2, '9001', 3), pastUse(3, '7310', 7), pastUse(4, '7310', 2)]

  return {
    ...emptyState(),
    careers,
    laboratories,
    teachers,
    subjects,
    students,
    periods: [
      {
        id: id(6, 1),
        name: 'Período demo',
        startDate: addDays(iso, -60),
        endDate: addDays(iso, 120),
        isActive: true,
      },
    ],
    records,
    surveySettings: { open: true, requireUsage: true, updatedAt: null },
  }
}
