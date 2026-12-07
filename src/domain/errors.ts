/**
 * Errores de dominio: representan violaciones de reglas de negocio.
 * No dependen de ninguna tecnología (HTTP, Supabase, React).
 */
export class DomainError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'DomainError'
    this.code = code
  }
}

export class InvalidStudentCodeError extends DomainError {
  constructor(message = 'El código de estudiante no es válido.') {
    super('INVALID_STUDENT_CODE', message)
  }
}

export class StudentNotFoundError extends DomainError {
  constructor(studentCode: string) {
    super(
      'STUDENT_NOT_FOUND',
      `No existe un estudiante con el código ${studentCode}. Usa el registro de primera vez.`,
    )
  }
}

export class StudentAlreadyExistsError extends DomainError {
  constructor(studentCode: string) {
    super(
      'STUDENT_ALREADY_EXISTS',
      `Ya existe un estudiante con el código ${studentCode}. Usa el registro rápido.`,
    )
  }
}

export class DuplicateActiveSessionError extends DomainError {
  constructor(studentName: string, labName: string) {
    super(
      'DUPLICATE_ACTIVE_SESSION',
      `${studentName} ya tiene una sesión activa en ${labName}. Si necesita usar un laboratorio adicional, usa «Registrar otro laboratorio».`,
    )
  }
}

export class AlreadyInLaboratoryError extends DomainError {
  constructor(studentName: string, labName: string) {
    super(
      'ALREADY_IN_LAB',
      `${studentName} ya tiene una sesión activa en ${labName}.`,
    )
  }
}

export class NoActivePeriodError extends DomainError {
  constructor() {
    super(
      'NO_ACTIVE_PERIOD',
      'No hay un período académico activo. El administrador debe activar el período actual antes de registrar ingresos.',
    )
  }
}

export class SubjectNotFoundError extends DomainError {
  constructor() {
    super('SUBJECT_NOT_FOUND', 'La asignatura seleccionada no existe.')
  }
}

export class OutsideClassHoursError extends DomainError {
  constructor(subjectName: string, scheduleText: string) {
    super(
      'OUTSIDE_CLASS_HOURS',
      `Está fuera de la hora de clase de ${subjectName}. Horario: ${scheduleText}.`,
    )
  }
}

export class ClassCancelledError extends DomainError {
  constructor(subjectName: string, reason: string) {
    super(
      'CLASS_CANCELLED',
      `La clase de hoy de ${subjectName} fue suspendida${reason ? `: ${reason}` : '.'}`,
    )
  }
}

export class SubjectWithoutLaboratoryError extends DomainError {
  constructor(subjectName: string) {
    super(
      'SUBJECT_WITHOUT_LAB',
      `La asignatura ${subjectName} no tiene un laboratorio asignado. Contacta al administrador.`,
    )
  }
}

export class LaboratoryNotFoundError extends DomainError {
  constructor() {
    super('LAB_NOT_FOUND', 'El laboratorio seleccionado no existe.')
  }
}

export class LaboratoryFullError extends DomainError {
  constructor(labName: string, capacity: number) {
    super(
      'LAB_FULL',
      `El laboratorio ${labName} está a su capacidad máxima (${capacity} puestos).`,
    )
  }
}

export class LaboratoryInactiveError extends DomainError {
  constructor(labName: string) {
    super('LAB_INACTIVE', `El laboratorio ${labName} no está disponible en este momento.`)
  }
}

export class SessionNotFoundError extends DomainError {
  constructor() {
    super('SESSION_NOT_FOUND', 'No se encontró la sesión indicada.')
  }
}

// ---------- Código QR dinámico y autenticación ----------

export class InvalidRotationSecondsError extends DomainError {
  constructor() {
    super(
      'INVALID_ROTATION_SECONDS',
      'El intervalo de rotación del QR debe ser un número entero entre 10 y 120 segundos.',
    )
  }
}

export class QrSessionNotFoundError extends DomainError {
  constructor() {
    super('QR_SESSION_NOT_FOUND', 'No se encontró la sesión QR indicada.')
  }
}

export class QrSessionClosedError extends DomainError {
  constructor() {
    super('QR_SESSION_CLOSED', 'La sesión QR ya está cerrada.')
  }
}

export class QrSessionAlreadyOpenError extends DomainError {
  constructor(subjectName: string) {
    super(
      'QR_SESSION_ALREADY_OPEN',
      `Ya hay una sesión QR abierta para ${subjectName}. Ciérrala antes de abrir otra.`,
    )
  }
}

export class NotAuthenticatedError extends DomainError {
  constructor() {
    super('NOT_AUTHENTICATED', 'Debes iniciar sesión como técnico o docente para esta acción.')
  }
}

export class InvalidCredentialsError extends DomainError {
  constructor() {
    super('INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.')
  }
}
