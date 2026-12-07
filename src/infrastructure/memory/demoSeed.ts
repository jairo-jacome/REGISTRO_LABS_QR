/**
 * Catálogo de demostración (VITE_DEMO_MODE=true). Datos ficticios para
 * mostrar y probar la interfaz sin base de datos:
 *   - un período activo que incluye la fecha de hoy
 *   - los 4 laboratorios de la facultad
 *   - asignaturas cuyo horario cubre TODO el día, todos los días, para que
 *     el registro (QR o asistido) funcione a cualquier hora de la demo
 *   - algunos estudiantes ficticios
 */
import type { ScheduleSlot } from '@/domain/schedule'
import { addDays, toIsoDate } from '@/domain/week'
import { emptyState, type MemoryState } from './store'

export const DEMO_ADMIN = {
  id: 'de000000-0000-4000-8000-00000000ad01',
  email: 'admin@demo.local',
  password: 'demo1234',
}

const id = (n: number) => `de000000-0000-4000-8000-${n.toString().padStart(12, '0')}`

/** Todo el día, los 7 días (solo para la demo: el formulario real limita a L–V 07–18). */
const ALL_DAY: ScheduleSlot[] = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
  day,
  startTime: '00:00',
  endTime: '24:00',
}))

export function demoSeed(today: Date = new Date()): MemoryState {
  const iso = toIsoDate(today)
  const careers = [
    { id: id(1), name: 'Ingeniería Mecánica' },
    { id: id(2), name: 'Ingeniería Industrial' },
    { id: id(3), name: 'Ingeniería en Mantenimiento Industrial' },
    { id: id(4), name: 'Ingeniería Automotriz' },
  ]
  const labs = [
    { id: id(11), code: 'LAB-IC', name: 'Laboratorio de Instrumentación y Control', location: 'Facultad de Mecánica', capacity: 40, isActive: true },
    { id: id(12), code: 'LAB-RM', name: 'Laboratorio de Resistencia de Materiales', location: 'Facultad de Mecánica', capacity: 40, isActive: true },
    { id: id(13), code: 'LAB-MET', name: 'Laboratorio de Metrología', location: 'Facultad de Mecánica', capacity: 30, isActive: true },
    { id: id(14), code: 'LAB-TH', name: 'Laboratorio de Turbomaquinaria e Hidráulica', location: 'Facultad de Mecánica', capacity: 25, isActive: true },
  ]
  const teachers = [
    { id: id(21), fullName: 'Ing. Carla Andrade (demo)', email: null },
    { id: id(22), fullName: 'Ing. Jorge Paredes (demo)', email: null },
    { id: id(23), fullName: 'Ing. Lucía Benítez (demo)', email: null },
  ]
  const subjects = [
    { id: id(31), name: 'Metrología Dimensional', careerId: id(1), laboratoryId: id(13), teacherId: id(21), schedule: ALL_DAY },
    { id: id(32), name: 'Instrumentación Industrial', careerId: id(2), laboratoryId: id(11), teacherId: id(22), schedule: ALL_DAY },
    { id: id(33), name: 'Mecánica de Fluidos', careerId: id(1), laboratoryId: id(14), teacherId: id(23), schedule: ALL_DAY },
    {
      id: id(34),
      name: 'Resistencia de Materiales II',
      careerId: id(4),
      laboratoryId: id(12),
      teacherId: id(22),
      schedule: [
        { day: 2, startTime: '07:00', endTime: '09:00' },
        { day: 4, startTime: '07:00', endTime: '09:00' },
      ],
    },
  ]
  const students = [
    { id: id(41), studentCode: '8677', firstName: 'Ana Lucía', lastName: 'Pérez Guamán', careerId: id(1) },
    { id: id(42), studentCode: '9001', firstName: 'Luis Andrés', lastName: 'Mora Cando', careerId: id(1) },
    { id: id(43), studentCode: '9002', firstName: 'Eva María', lastName: 'Ríos Yépez', careerId: id(2) },
    { id: id(44), studentCode: '7310', firstName: 'Diego', lastName: 'Salazar Ortiz', careerId: id(4) },
    { id: id(45), studentCode: '6521', firstName: 'Paula', lastName: 'Vinueza Lara', careerId: id(3) },
  ].map((s) => ({ ...s, createdAt: `${addDays(iso, -30)}T12:00:00.000Z` }))

  return {
    ...emptyState(),
    careers,
    laboratories: labs,
    teachers,
    subjects: subjects.map((s) => ({ ...s, level: null, parallel: null, enrolled: null })),
    students,
    periods: [
      {
        id: id(51),
        name: 'Período demo',
        startDate: addDays(iso, -60),
        endDate: addDays(iso, 120),
        isActive: true,
      },
    ],
  }
}
