/**
 * PUERTOS (arquitectura hexagonal).
 *
 * Interfaces que la capa de aplicación define y que los adaptadores de
 * infraestructura (Supabase, in-memory, etc.) deben implementar.
 * La aplicación NUNCA importa nada de infraestructura: solo estos contratos.
 */
import type { Student } from '@/domain/student'
import type { Laboratory } from '@/domain/laboratory'
import type { Career, Subject, Teacher } from '@/domain/catalog'
import type { UsageRecord } from '@/domain/usageRecord'
import type { AcademicPeriod } from '@/domain/academicPeriod'
import type { ScheduleSlot } from '@/domain/schedule'
import type { ClassNote, ClassNoteType } from '@/domain/classNote'

// ---------- DTOs / modelos de lectura ----------

export interface NewStudent {
  studentCode: string
  firstName: string
  lastName: string
  careerId?: string | null
}

export interface NewUsageRecord {
  studentId: string
  laboratoryId: string
  subjectId?: string | null
  teacherId?: string | null
  periodId?: string | null
}

export interface NewLaboratory {
  code: string
  name: string
  location?: string | null
  capacity: number
}

export interface UpdateLaboratory {
  id: string
  code: string
  name: string
  location?: string | null
  capacity: number
}

export interface NewSubject {
  name: string
  careerId: string
  laboratoryId: string
  schedule: ScheduleSlot[]
}

export interface UpdateSubject {
  id: string
  name: string
  careerId: string
  laboratoryId: string
  schedule: ScheduleSlot[]
}

export interface NewTeacher {
  fullName: string
  email?: string | null
  /** Asignaturas que dicta: la carrera se deriva automáticamente de ellas. */
  subjectIds: string[]
}

export interface UpdateTeacher {
  id: string
  fullName: string
  email?: string | null
  /** Lista FINAL de asignaturas que dicta: las que no estén aquí se le quitan. */
  subjectIds: string[]
}

export interface NewPeriod {
  name: string
  startDate: string
  endDate: string
}

export interface NewClassNote {
  subjectId: string
  date: string
  type: ClassNoteType
  note: string
}

/** Vista de una sesión con datos ya unidos (para monitor y reportes). */
export interface SessionView {
  id: string
  student: {
    id: string
    studentCode: string
    fullName: string
    firstName: string
    lastName: string
    careerName: string | null
  }
  laboratory: {
    id: string
    code: string
    name: string
  }
  subjectId: string | null
  subjectName: string | null
  teacherName: string | null
  periodId: string | null
  checkInAt: string
  checkOutAt: string | null
}

export interface SessionFilter {
  onlyActive?: boolean
  from?: string
  to?: string
  laboratoryId?: string
  subjectId?: string
  teacherId?: string
  periodId?: string
}

// ---------- Puertos de salida (driven ports) ----------

export interface StudentRepository {
  findByCode(studentCode: string): Promise<Student | null>
  search(query: string): Promise<Student[]>
  list(): Promise<Student[]>
  count(): Promise<number>
  create(input: NewStudent): Promise<Student>
  /** Elimina al estudiante y, en cascada, todos sus registros de uso. */
  delete(id: string): Promise<void>
}

export interface LaboratoryRepository {
  list(): Promise<Laboratory[]>
  findById(id: string): Promise<Laboratory | null>
  create(input: NewLaboratory): Promise<Laboratory>
  update(input: UpdateLaboratory): Promise<Laboratory>
  setActive(id: string, isActive: boolean): Promise<void>
  /** Falla si el laboratorio tiene registros de uso asociados. */
  delete(id: string): Promise<void>
}

export interface CatalogRepository {
  listCareers(): Promise<Career[]>
  listSubjects(): Promise<Subject[]>
  listTeachers(): Promise<Teacher[]>
  findSubjectById(id: string): Promise<Subject | null>
  createSubject(input: NewSubject): Promise<Subject>
  /** Actualiza la asignatura (no toca el docente asignado). */
  updateSubject(input: UpdateSubject): Promise<Subject>
  /** Crea el docente y lo asigna como titular de las asignaturas indicadas. */
  createTeacher(input: NewTeacher): Promise<Teacher>
  /** Actualiza nombres/correo y reemplaza sus asignaturas por la lista indicada. */
  updateTeacher(input: UpdateTeacher): Promise<Teacher>
  deleteSubject(id: string): Promise<void>
  deleteTeacher(id: string): Promise<void>
}

export interface PeriodRepository {
  list(): Promise<AcademicPeriod[]>
  getActive(): Promise<AcademicPeriod | null>
  create(input: NewPeriod): Promise<AcademicPeriod>
  /** Activa el período indicado y desactiva todos los demás. */
  activate(id: string): Promise<void>
  delete(id: string): Promise<void>
}

export interface UsageRecordRepository {
  /** Todas las sesiones activas del estudiante (puede estar en varios laboratorios). */
  findActiveByStudent(studentId: string): Promise<UsageRecord[]>
  countActiveByLaboratory(laboratoryId: string): Promise<number>
  /** Asignaturas en las que el estudiante se ha registrado alguna vez. */
  listSubjectIdsByStudent(studentId: string): Promise<string[]>
  checkIn(input: NewUsageRecord): Promise<UsageRecord>
  checkOut(recordId: string, at: string): Promise<void>
  listSessions(filter: SessionFilter): Promise<SessionView[]>
}

/** Notas de clase del calendario (suspensiones y anotaciones por fecha). */
export interface ClassNoteRepository {
  /** Notas cuyas fechas caen dentro del rango [from, to] (yyyy-mm-dd). */
  listBetween(from: string, to: string): Promise<ClassNote[]>
  create(input: NewClassNote): Promise<ClassNote>
  delete(id: string): Promise<void>
}

/** Puerto de eventos en tiempo real: notifica cambios en los registros de uso. */
export interface SessionEvents {
  subscribe(onChange: () => void): () => void
}

/**
 * Puerto de reloj: permite que los casos de uso dependan del «ahora» sin
 * llamar a `new Date()` directamente (las pruebas controlan el tiempo).
 */
export interface Clock {
  now(): Date
}

export const systemClock: Clock = { now: () => new Date() }

/** Conjunto completo de puertos que necesita la aplicación. */
export interface Ports {
  clock: Clock
  students: StudentRepository
  laboratories: LaboratoryRepository
  catalog: CatalogRepository
  periods: PeriodRepository
  records: UsageRecordRepository
  classNotes: ClassNoteRepository
  events: SessionEvents
}
