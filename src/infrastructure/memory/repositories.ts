/**
 * Adaptadores IN-MEMORY de los puertos de la aplicación.
 *
 * Implementan exactamente los mismos contratos que los adaptadores de
 * Supabase: se usan en las pruebas automatizadas y en el modo demo
 * (VITE_DEMO_MODE=true), que permite ejecutar la interfaz completa sin
 * base de datos.
 */
import type {
  CatalogRepository,
  ClassNoteRepository,
  Clock,
  LaboratoryRepository,
  PeriodRepository,
  SessionEvents,
  SessionView,
  StudentRepository,
  UsageRecordRepository,
} from '@/application/ports'
import type { UsageRecord } from '@/domain/usageRecord'
import type { Student } from '@/domain/student'
import { subjectLabel } from '@/domain/catalog'
import { MemoryStore, newId, type MemoryState } from './store'

/** Error equivalente a una violación de restricción de la base de datos. */
export class MemoryConstraintError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'MemoryConstraintError'
    this.code = code
  }
}

function notFound(what: string): never {
  throw new Error(`No existe ${what}.`)
}

export function memoryStudentRepository(store: MemoryStore, clock: Clock): StudentRepository {
  return {
    async findByCode(studentCode) {
      return store.read().students.find((s) => s.studentCode === studentCode) ?? null
    },
    async search(query) {
      const q = query.toLowerCase()
      return store
        .read()
        .students.filter(
          (s) =>
            s.studentCode.includes(q) ||
            s.firstName.toLowerCase().includes(q) ||
            s.lastName.toLowerCase().includes(q),
        )
        .sort((a, b) => a.lastName.localeCompare(b.lastName))
        .slice(0, 50)
    },
    async list() {
      return [...store.read().students].sort((a, b) => a.lastName.localeCompare(b.lastName))
    },
    async count() {
      return store.read().students.length
    },
    async create(input) {
      return store.write((db) => {
        if (!/^[0-9]{4,6}$/.test(input.studentCode)) {
          throw new MemoryConstraintError('23514', 'student_code_check')
        }
        if (db.students.some((s) => s.studentCode === input.studentCode)) {
          throw new MemoryConstraintError('23505', 'students_student_code_key')
        }
        const student: Student = {
          id: newId(),
          studentCode: input.studentCode,
          firstName: input.firstName,
          lastName: input.lastName,
          careerId: input.careerId ?? null,
          createdAt: clock.now().toISOString(),
        }
        db.students.push(student)
        return student
      })
    },
    async delete(id) {
      store.write((db) => {
        db.students = db.students.filter((s) => s.id !== id)
        db.records = db.records.filter((r) => r.studentId !== id)
        db.csuqResponses = db.csuqResponses.filter((r) => r.studentId !== id)
      })
    },
  }
}

export function memoryLaboratoryRepository(store: MemoryStore): LaboratoryRepository {
  return {
    async list() {
      return [...store.read().laboratories].sort((a, b) => a.name.localeCompare(b.name))
    },
    async findById(id) {
      return store.read().laboratories.find((l) => l.id === id) ?? null
    },
    async create(input) {
      return store.write((db) => {
        const lab = {
          id: newId(),
          code: input.code,
          name: input.name,
          location: input.location ?? null,
          capacity: input.capacity,
          isActive: true,
        }
        db.laboratories.push(lab)
        return lab
      })
    },
    async update(input) {
      return store.write((db) => {
        const lab = db.laboratories.find((l) => l.id === input.id) ?? notFound('el laboratorio')
        Object.assign(lab, {
          code: input.code,
          name: input.name,
          location: input.location ?? null,
          capacity: input.capacity,
        })
        return { ...lab }
      })
    },
    async setActive(id, isActive) {
      store.write((db) => {
        const lab = db.laboratories.find((l) => l.id === id) ?? notFound('el laboratorio')
        lab.isActive = isActive
      })
    },
    async delete(id) {
      store.write((db) => {
        if (db.records.some((r) => r.laboratoryId === id)) {
          throw new Error(
            'No se puede eliminar el laboratorio porque tiene registros de uso asociados. Márcalo como cerrado en su lugar.',
          )
        }
        db.laboratories = db.laboratories.filter((l) => l.id !== id)
        for (const r of db.csuqResponses) if (r.laboratoryId === id) r.laboratoryId = null
      })
    },
  }
}

export function memoryCatalogRepository(store: MemoryStore): CatalogRepository {
  return {
    async listCareers() {
      return [...store.read().careers].sort((a, b) => a.name.localeCompare(b.name))
    },
    async listSubjects() {
      return [...store.read().subjects].sort((a, b) => a.name.localeCompare(b.name))
    },
    async listTeachers() {
      return [...store.read().teachers].sort((a, b) => a.fullName.localeCompare(b.fullName))
    },
    async findSubjectById(id) {
      return store.read().subjects.find((s) => s.id === id) ?? null
    },
    async createSubject(input) {
      return store.write((db) => {
        const subject = {
          id: newId(),
          name: input.name,
          careerId: input.careerId,
          laboratoryId: input.laboratoryId,
          teacherId: null,
          schedule: input.schedule,
          level: input.level ?? null,
          parallel: input.parallel ?? null,
          enrolled: input.enrolled ?? null,
        }
        db.subjects.push(subject)
        return subject
      })
    },
    async updateSubject(input) {
      return store.write((db) => {
        const s = db.subjects.find((x) => x.id === input.id) ?? notFound('la asignatura')
        Object.assign(s, {
          name: input.name,
          careerId: input.careerId,
          laboratoryId: input.laboratoryId,
          schedule: input.schedule,
          level: input.level ?? null,
          parallel: input.parallel ?? null,
          enrolled: input.enrolled ?? null,
        })
        return { ...s }
      })
    },
    async createTeacher(input) {
      return store.write((db) => {
        const teacher = { id: newId(), fullName: input.fullName, email: input.email ?? null }
        db.teachers.push(teacher)
        for (const s of db.subjects) if (input.subjectIds.includes(s.id)) s.teacherId = teacher.id
        return teacher
      })
    },
    async updateTeacher(input) {
      return store.write((db) => {
        const t = db.teachers.find((x) => x.id === input.id) ?? notFound('el docente')
        t.fullName = input.fullName
        t.email = input.email ?? null
        for (const s of db.subjects) {
          if (s.teacherId === t.id) s.teacherId = null
          if (input.subjectIds.includes(s.id)) s.teacherId = t.id
        }
        return { ...t }
      })
    },
    async deleteSubject(id) {
      store.write((db) => {
        db.subjects = db.subjects.filter((s) => s.id !== id)
        db.classNotes = db.classNotes.filter((n) => n.subjectId !== id)
        for (const r of db.records) if (r.subjectId === id) r.subjectId = null
      })
    },
    async deleteTeacher(id) {
      store.write((db) => {
        db.teachers = db.teachers.filter((t) => t.id !== id)
        for (const s of db.subjects) if (s.teacherId === id) s.teacherId = null
        for (const r of db.records) if (r.teacherId === id) r.teacherId = null
      })
    },
  }
}

export function memoryPeriodRepository(store: MemoryStore): PeriodRepository {
  return {
    async list() {
      return [...store.read().periods].sort((a, b) => b.startDate.localeCompare(a.startDate))
    },
    async getActive() {
      return store.read().periods.find((p) => p.isActive) ?? null
    },
    async create(input) {
      return store.write((db) => {
        const period = { id: newId(), ...input, isActive: false }
        db.periods.push(period)
        return period
      })
    },
    async activate(id) {
      store.write((db) => {
        for (const p of db.periods) p.isActive = p.id === id
      })
    },
    async delete(id) {
      store.write((db) => {
        db.periods = db.periods.filter((p) => p.id !== id)
        for (const r of db.records) if (r.periodId === id) r.periodId = null
      })
    },
  }
}

/** Une un registro con estudiante, laboratorio, asignatura y docente. */
export function toSessionView(db: MemoryState, r: UsageRecord): SessionView {
  const student = db.students.find((s) => s.id === r.studentId)
  const lab = db.laboratories.find((l) => l.id === r.laboratoryId)
  const career = db.careers.find((c) => c.id === student?.careerId)
  return {
    id: r.id,
    student: {
      id: student?.id ?? '',
      studentCode: student?.studentCode ?? '',
      fullName: `${student?.firstName ?? ''} ${student?.lastName ?? ''}`.trim(),
      firstName: student?.firstName ?? '',
      lastName: student?.lastName ?? '',
      careerName: career?.name ?? null,
    },
    laboratory: { id: r.laboratoryId, code: lab?.code ?? '', name: lab?.name ?? '' },
    subjectId: r.subjectId,
    subjectName: db.subjects.find((s) => s.id === r.subjectId)?.name ?? null,
    subjectLabel: r.subjectId ? subjectLabel(db.subjects.find((s) => s.id === r.subjectId)) : null,
    teacherName: db.teachers.find((t) => t.id === r.teacherId)?.fullName ?? null,
    periodId: r.periodId,
    checkInAt: r.checkInAt,
    checkOutAt: r.checkOutAt,
    checkinMethod: r.checkinMethod,
    checkoutSource: r.checkoutSource,
  }
}

export function memoryUsageRecordRepository(store: MemoryStore, clock: Clock): UsageRecordRepository {
  return {
    async findActiveByStudent(studentId) {
      return store.read().records.filter((r) => r.studentId === studentId && r.checkOutAt === null)
    },
    async countActiveByLaboratory(laboratoryId) {
      return store
        .read()
        .records.filter((r) => r.laboratoryId === laboratoryId && r.checkOutAt === null).length
    },
    async listSubjectIdsByStudent(studentId) {
      const ids = store
        .read()
        .records.filter((r) => r.studentId === studentId && r.subjectId)
        .map((r) => r.subjectId as string)
      return [...new Set(ids)]
    },
    async checkIn(input) {
      return store.write((db) => {
        // Igual que el índice único parcial de la BD
        const clash = db.records.some(
          (r) =>
            r.studentId === input.studentId &&
            r.laboratoryId === input.laboratoryId &&
            r.checkOutAt === null,
        )
        if (clash) {
          throw new MemoryConstraintError('23505', 'uniq_active_session_per_student_lab')
        }
        const replay =
          input.qrSessionId &&
          db.records.some((r) => r.qrSessionId === input.qrSessionId && r.studentId === input.studentId)
        if (replay) {
          throw new MemoryConstraintError('23505', 'uniq_usage_per_qr_session_student')
        }
        const record: UsageRecord = {
          id: newId(),
          studentId: input.studentId,
          laboratoryId: input.laboratoryId,
          subjectId: input.subjectId ?? null,
          teacherId: input.teacherId ?? null,
          periodId: input.periodId ?? null,
          checkInAt: clock.now().toISOString(),
          checkOutAt: null,
          checkinMethod: input.checkinMethod ?? 'manual',
          qrSessionId: input.qrSessionId ?? null,
          checkoutSource: null,
        }
        db.records.push(record)
        return record
      })
    },
    async checkOut(recordId, at, source) {
      store.write((db) => {
        const r = db.records.find((x) => x.id === recordId) ?? notFound('la sesión')
        r.checkOutAt = at
        r.checkoutSource = source
      })
    },
    async listSessions(filter) {
      const db = store.read()
      return db.records
        .filter((r) => {
          if (filter.onlyActive && r.checkOutAt !== null) return false
          if (filter.from && r.checkInAt < filter.from) return false
          if (filter.to && r.checkInAt > filter.to) return false
          if (filter.laboratoryId && r.laboratoryId !== filter.laboratoryId) return false
          if (filter.subjectId && r.subjectId !== filter.subjectId) return false
          if (filter.teacherId && r.teacherId !== filter.teacherId) return false
          if (filter.periodId && r.periodId !== filter.periodId) return false
          return true
        })
        .sort((a, b) => b.checkInAt.localeCompare(a.checkInAt))
        .map((r) => toSessionView(db, r))
    },
  }
}

export function memoryClassNoteRepository(store: MemoryStore, clock: Clock): ClassNoteRepository {
  return {
    async listBetween(from, to) {
      return store.read().classNotes.filter((n) => n.date >= from && n.date <= to)
    },
    async create(input) {
      return store.write((db) => {
        const note = { id: newId(), ...input, createdAt: clock.now().toISOString() }
        db.classNotes.push(note)
        return note
      })
    },
    async delete(id) {
      store.write((db) => {
        db.classNotes = db.classNotes.filter((n) => n.id !== id)
      })
    },
  }
}

export function memorySessionEvents(store: MemoryStore): SessionEvents {
  return { subscribe: (onChange) => store.subscribe(onChange) }
}
