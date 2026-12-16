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
import type { CheckinMethod, CheckoutSource, UsageRecord } from '@/domain/usageRecord'
import type { QrSession } from '@/domain/qrSession'
import type { ScanAttempt, ScanOutcome } from '@/domain/scanAttempt'
import type { AcademicPeriod } from '@/domain/academicPeriod'
import type { ScheduleSlot } from '@/domain/schedule'
import type { ClassNote, ClassNoteType } from '@/domain/classNote'
import type { CsuqAnswer, CsuqSubmitStatus } from '@/domain/csuq'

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
  /** Por defecto 'manual'. */
  checkinMethod?: CheckinMethod
  qrSessionId?: string | null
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
  /** PAO */
  level?: number | null
  parallel?: string | null
  enrolled?: number | null
}

export interface UpdateSubject {
  id: string
  name: string
  careerId: string
  laboratoryId: string
  schedule: ScheduleSlot[]
  level?: number | null
  parallel?: string | null
  enrolled?: number | null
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
  /** Nombre + PAO + paralelo (p. ej. «Programación · PAO 2 · P1»). */
  subjectLabel: string | null
  teacherName: string | null
  periodId: string | null
  checkInAt: string
  checkOutAt: string | null
  checkinMethod: CheckinMethod
  checkoutSource: CheckoutSource | null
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
  checkOut(recordId: string, at: string, source: CheckoutSource): Promise<void>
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

// ---------- Código QR dinámico ----------

export interface OpenQrSessionInput {
  subjectId: string
  rotationSeconds: number
}

/** Token vigente de una sesión, tal como lo emite el servidor. */
export interface QrDisplayToken {
  sessionId: string
  /** true si la sesión ya terminó (cerrada o fuera de su franja): no hay token. */
  closed: boolean
  token: string | null
  step: number | null
  rotationSeconds: number | null
  validFrom: string | null
  validUntil: string | null
  /** Hora del servidor al emitir el token (para calcular la cuenta regresiva sin desfase). */
  serverNow: string
  closesAt: string
  /** Estudiantes registrados con esta sesión QR. */
  registeredCount: number
}

export interface TokenCheckInInput {
  token: string
  studentCode: string
  /** Solo si el estudiante no existe (primer registro). */
  firstName?: string | null
  lastName?: string | null
  careerId?: string | null
}

export interface DateRange {
  /** ISO timestamp inclusivo */
  from: string
  /** ISO timestamp inclusivo */
  to: string
}

/**
 * Puerto del servidor de QR. Los tokens se emiten y validan SIEMPRE del
 * lado del servidor: el adaptador nunca entrega el secreto de la sesión.
 */
export interface QrGateway {
  openSession(input: OpenQrSessionInput): Promise<QrSession>
  closeSession(sessionId: string): Promise<void>
  listActiveSessions(): Promise<QrSession[]>
  /** Sesiones abiertas dentro del rango (por opened_at). */
  listSessions(range: DateRange): Promise<QrSession[]>
  currentToken(sessionId: string): Promise<QrDisplayToken>
  /**
   * Valida el token, aplica las reglas de ingreso, inserta el registro y
   * guarda el intento. Los resultados de negocio NUNCA son excepciones.
   */
  checkInWithToken(input: TokenCheckInInput): Promise<ScanOutcome>
  listScanAttempts(range: DateRange): Promise<ScanAttempt[]>
}

// ---------- Encuesta de usabilidad CSUQ (temporal) ----------

export interface CsuqSubmitInput {
  studentCode: string
  /** 16 respuestas: 1..7 o null («No aplica»). */
  answers: CsuqAnswer[]
  laboratoryId?: string | null
  comment?: string | null
}

export interface CsuqSettings {
  open: boolean
  /** Solo pueden responder estudiantes con registros de uso reales. */
  requireUsage: boolean
  updatedAt: string | null
}

export interface CsuqSettingsPatch {
  open?: boolean
  requireUsage?: boolean
}

/** Respuesta con los datos unidos para el administrador (nunca el nombre). */
export interface CsuqResponseView {
  id: string
  studentId: string
  studentCode: string
  careerName: string | null
  laboratoryId: string | null
  laboratoryCode: string | null
  answers: CsuqAnswer[]
  comment: string | null
  /** Registros de uso reales del estudiante al responder. */
  usageCount: number
  createdAt: string
}

/**
 * Puerto de la encuesta. El envío público pasa por el servidor, que valida
 * todo y responde con un estado (nunca excepciones de negocio). El resto
 * de operaciones exige un usuario autenticado.
 */
export interface SurveyGateway {
  /** ¿Está abierta la encuesta? (público) */
  isOpen(): Promise<boolean>
  /** Guarda la respuesta (público). */
  submit(input: CsuqSubmitInput): Promise<CsuqSubmitStatus>
  getSettings(): Promise<CsuqSettings>
  updateSettings(patch: CsuqSettingsPatch): Promise<CsuqSettings>
  listResponses(): Promise<CsuqResponseView[]>
  deleteResponse(id: string): Promise<void>
}

// ---------- Autenticación (técnicos / docentes) ----------

export interface AuthUser {
  id: string
  email: string
}

export interface AuthSession {
  user: AuthUser
}

export interface AuthGateway {
  signIn(email: string, password: string): Promise<AuthSession>
  signOut(): Promise<void>
  getSession(): Promise<AuthSession | null>
  onChange(listener: (session: AuthSession | null) => void): () => void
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
  qr: QrGateway
  survey: SurveyGateway
  auth: AuthGateway
}
