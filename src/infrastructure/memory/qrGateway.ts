/**
 * «Servidor» QR in-memory: emula en el navegador (modo demo) y en las
 * pruebas lo que hacen las funciones SQL de supabase/migrations/qr_dynamic.sql.
 *
 * - El secreto de cada sesión se guarda dentro del almacén y NUNCA sale
 *   por el puerto (las sesiones se devuelven sin `secretHex`).
 * - La firma usa la misma fórmula que pgcrypto (vector dorado en pruebas).
 * - Las reglas de ingreso reutilizan la regla compartida checkInStudent.
 * - Los resultados de negocio nunca son excepciones y siempre se registra
 *   el intento; el primer registro de un estudiante es atómico.
 */
import type { CheckInDeps } from '@/application/use-cases/checkInStudent'
import { checkInStudent } from '@/application/use-cases/checkInStudent'
import type {
  Clock,
  QrDisplayToken,
  QrGateway,
  StudentRepository,
} from '@/application/ports'
import type { QrSession } from '@/domain/qrSession'
import { assertRotationSeconds, isQrSessionOpen } from '@/domain/qrSession'
import {
  bytesToHex,
  evaluateQrStep,
  hexToBytes,
  issueQrToken,
  parseQrToken,
  qrStepAt,
  qrStepEndMs,
  qrStepStartMs,
  verifyQrSignature,
  type HmacSha256,
} from '@/domain/qrToken'
import {
  scanMessage,
  STUDENT_NOT_REGISTERED,
  type ScanAttempt,
  type ScanOutcome,
  type ScanResult,
} from '@/domain/scanAttempt'
import { slotEndAt, slotInProgress } from '@/domain/schedule'
import { toIsoDate } from '@/domain/week'
import {
  ClassCancelledError,
  DomainError,
  LaboratoryInactiveError,
  NoActivePeriodError,
  NotAuthenticatedError,
  OutsideClassHoursError,
  QrSessionAlreadyOpenError,
  QrSessionNotFoundError,
  SubjectNotFoundError,
  SubjectWithoutLaboratoryError,
} from '@/domain/errors'
import { formatSchedule } from '@/domain/schedule'
import { normalizeStudentCode } from '@/domain/studentCode'
import { subjectLabel } from '@/domain/catalog'
import { studentFullName } from '@/domain/student'
import type { MemoryStore, StoredQrSession } from './store'
import { newId } from './store'
import { MemoryConstraintError } from './repositories'

export interface MemoryQrDeps extends CheckInDeps {
  store: MemoryStore
  clock: Clock
  students: StudentRepository
  hmac: HmacSha256
  randomSecret: () => Uint8Array
  /** Usuario autenticado (técnico/docente) o null si es anónimo. */
  currentUserId: () => string | null
}

/** Excepción interna para abortar la «transacción» con un resultado de negocio. */
class Reject extends Error {
  readonly result: ScanResult
  readonly detail: string
  constructor(result: ScanResult, detail: string) {
    super(detail)
    this.result = result
    this.detail = detail
  }
}

const publicSession = (s: StoredQrSession): QrSession => {
  const { secretHex: _secret, ...rest } = s
  void _secret
  return rest
}

export function memoryQrGateway(deps: MemoryQrDeps): QrGateway {
  const { store, clock } = deps

  const requireUser = (): string => {
    const id = deps.currentUserId()
    if (!id) throw new NotAuthenticatedError()
    return id
  }

  const findSession = (id: string) => store.read().qrSessions.find((s) => s.id === id) ?? null

  function logAttempt(
    attempt: Omit<ScanAttempt, 'id' | 'createdAt'>,
    extra: Partial<ScanOutcome> = {},
  ): ScanOutcome {
    store.write((db) => {
      db.scanAttempts.push({ ...attempt, id: newId(), createdAt: clock.now().toISOString() })
    })
    const reason = attempt.result === 'rule_rejected' ? attempt.detail : null
    return {
      ok: attempt.result === 'valid',
      result: attempt.result,
      reason,
      message: scanMessage(attempt.result, reason),
      tokenAgeSeconds: attempt.tokenAgeSeconds,
      ...extra,
    }
  }

  return {
    async openSession({ subjectId, rotationSeconds }) {
      const userId = requireUser()
      assertRotationSeconds(rotationSeconds)
      const now = clock.now()

      const subject = await deps.catalog.findSubjectById(subjectId)
      if (!subject) throw new SubjectNotFoundError()
      if (!subject.laboratoryId) throw new SubjectWithoutLaboratoryError(subject.name)
      if (!(await deps.periods.getActive())) throw new NoActivePeriodError()

      const slot = slotInProgress(subject.schedule, now)
      if (!slot) throw new OutsideClassHoursError(subject.name, formatSchedule(subject.schedule))
      const today = toIsoDate(now)
      const cancelled = (await deps.classNotes.listBetween(today, today)).find(
        (n) => n.subjectId === subject.id && n.type === 'cancelled',
      )
      if (cancelled) throw new ClassCancelledError(subject.name, cancelled.note)
      const lab = await deps.laboratories.findById(subject.laboratoryId)
      if (!lab || !lab.isActive) throw new LaboratoryInactiveError(lab?.name ?? 'asignado')

      return store.write((db) => {
        // sesiones vencidas que nadie cerró
        for (const s of db.qrSessions) {
          if (s.subjectId === subjectId && s.closedAt === null && new Date(s.closesAt) <= now) {
            s.closedAt = s.closesAt
          }
        }
        if (db.qrSessions.some((s) => s.subjectId === subjectId && s.closedAt === null)) {
          throw new QrSessionAlreadyOpenError(subject.name)
        }
        const session: StoredQrSession = {
          id: newId(),
          subjectId,
          laboratoryId: lab.id,
          rotationSeconds,
          openedAt: now.toISOString(),
          closesAt: slotEndAt(slot, now).toISOString(),
          closedAt: null,
          openedBy: userId,
          secretHex: bytesToHex(deps.randomSecret()),
        }
        db.qrSessions.push(session)
        return publicSession(session)
      })
    },

    async closeSession(sessionId) {
      requireUser()
      const now = clock.now()
      store.write((db) => {
        const s = db.qrSessions.find((x) => x.id === sessionId)
        if (!s) throw new QrSessionNotFoundError()
        if (s.closedAt === null) {
          s.closedAt = new Date(Math.min(now.getTime(), new Date(s.closesAt).getTime())).toISOString()
        }
      })
    },

    async listActiveSessions() {
      requireUser()
      const now = clock.now()
      return store
        .read()
        .qrSessions.filter((s) => isQrSessionOpen(s, now))
        .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
        .map(publicSession)
    },

    async listSessions(range) {
      requireUser()
      return store
        .read()
        .qrSessions.filter((s) => s.openedAt >= range.from && s.openedAt <= range.to)
        .map(publicSession)
    },

    async currentToken(sessionId): Promise<QrDisplayToken> {
      requireUser()
      const s = findSession(sessionId)
      if (!s) throw new QrSessionNotFoundError()
      const now = clock.now()
      const registeredCount = store.read().records.filter((r) => r.qrSessionId === s.id).length
      const base = { sessionId: s.id, serverNow: now.toISOString(), closesAt: s.closesAt, registeredCount }
      if (!isQrSessionOpen(s, now)) {
        return { ...base, closed: true, token: null, step: null, rotationSeconds: s.rotationSeconds, validFrom: null, validUntil: null }
      }
      const step = qrStepAt(now.getTime(), s.rotationSeconds)
      return {
        ...base,
        closed: false,
        token: await issueQrToken(deps.hmac, hexToBytes(s.secretHex), s.id, step),
        step,
        rotationSeconds: s.rotationSeconds,
        validFrom: new Date(qrStepStartMs(step, s.rotationSeconds)).toISOString(),
        validUntil: new Date(qrStepEndMs(step, s.rotationSeconds)).toISOString(),
      }
    },

    async checkInWithToken(input) {
      const now = clock.now()
      // 1. Formato
      const parts = parseQrToken(input.token)
      if (!parts) {
        return logAttempt({ sessionId: null, studentId: null, result: 'invalid', detail: 'MALFORMED_TOKEN', tokenStep: null, tokenAgeSeconds: null })
      }
      // 2. Sesión y firma
      const session = findSession(parts.sessionId)
      if (!session) {
        return logAttempt({ sessionId: null, studentId: null, result: 'invalid', detail: 'UNKNOWN_SESSION', tokenStep: parts.step, tokenAgeSeconds: null })
      }
      if (!(await verifyQrSignature(deps.hmac, hexToBytes(session.secretHex), parts))) {
        return logAttempt({ sessionId: session.id, studentId: null, result: 'invalid', detail: 'BAD_SIGNATURE', tokenStep: parts.step, tokenAgeSeconds: null })
      }
      const { verdict, ageSeconds } = evaluateQrStep(parts.step, now.getTime(), session.rotationSeconds)
      const base = { sessionId: session.id, tokenStep: parts.step, tokenAgeSeconds: ageSeconds }
      // 3. Sesión abierta y en franja
      if (!isQrSessionOpen(session, now)) {
        return logAttempt({ ...base, studentId: null, result: 'session_closed', detail: null })
      }
      // 4. Ventana de tiempo
      if (verdict === 'future') {
        return logAttempt({ ...base, studentId: null, result: 'invalid', detail: 'FUTURE_STEP' })
      }
      if (verdict === 'expired') {
        return logAttempt({ ...base, studentId: null, result: 'expired', detail: null })
      }
      // 5. Código de estudiante
      let code: string
      try {
        code = normalizeStudentCode(input.studentCode)
      } catch {
        return logAttempt({ ...base, studentId: null, result: 'rule_rejected', detail: 'INVALID_STUDENT_CODE' })
      }

      // 6. Reglas + inserción, todo o nada (el primer registro se deshace si falla)
      let studentId: string | null = null
      try {
        const outcome = await store.transaction(async () => {
          let student = await deps.students.findByCode(code)
          let created = false
          if (!student) {
            if (!input.firstName?.trim() || !input.lastName?.trim()) {
              throw new Reject('rule_rejected', STUDENT_NOT_REGISTERED)
            }
            student = await deps.students.create({
              studentCode: code,
              firstName: input.firstName.trim(),
              lastName: input.lastName.trim(),
              careerId: input.careerId ?? null,
            })
            created = true
          }
          studentId = created ? null : student.id
          if (store.read().records.some((r) => r.qrSessionId === session.id && r.studentId === student.id)) {
            throw new Reject('duplicate', 'ALREADY_REGISTERED_IN_SESSION')
          }
          const record = await checkInStudent(
            deps,
            student,
            { subjectId: session.subjectId },
            { allowAdditionalLab: true, checkinMethod: 'qr', qrSessionId: session.id },
          )
          const db = store.read()
          return {
            studentId: student.id,
            checkIn: {
              studentCode: student.studentCode,
              studentName: studentFullName(student),
              laboratoryName: db.laboratories.find((l) => l.id === record.laboratoryId)?.name ?? '',
              subjectName: db.subjects.find((s) => s.id === record.subjectId)?.name ?? '',
              subjectLabel: subjectLabel(db.subjects.find((s) => s.id === record.subjectId)),
              checkInAt: record.checkInAt,
            },
          }
        })
        return logAttempt(
          { ...base, studentId: outcome.studentId, result: 'valid', detail: null },
          { checkIn: outcome.checkIn },
        )
      } catch (error) {
        let result: ScanResult
        let detail: string
        if (error instanceof Reject) {
          result = error.result
          detail = error.detail
        } else if (error instanceof MemoryConstraintError && error.code === '23505') {
          result = 'duplicate'
          detail = 'UNIQUE_VIOLATION'
        } else if (error instanceof DomainError) {
          result = error.code === 'ALREADY_IN_LAB' ? 'duplicate' : 'rule_rejected'
          detail = error.code
        } else {
          throw error
        }
        return logAttempt({ ...base, studentId, result, detail })
      }
    },

    async listScanAttempts(range) {
      requireUser()
      return store
        .read()
        .scanAttempts.filter((a) => a.createdAt >= range.from && a.createdAt <= range.to)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
  }
}
