/**
 * Adaptador Supabase del puerto QrGateway: todo pasa por funciones RPC
 * SECURITY DEFINER (supabase/migrations/qr_dynamic.sql). El navegador
 * nunca recibe el secreto de la sesión, solo tokens ya firmados.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { QrDisplayToken, QrGateway } from '@/application/ports'
import type { QrSession } from '@/domain/qrSession'
import { subjectLabel } from '@/domain/catalog'
import {
  isScanResult,
  scanMessage,
  type ScanAttempt,
  type ScanOutcome,
} from '@/domain/scanAttempt'
import {
  DomainError,
  InvalidRotationSecondsError,
  NoActivePeriodError,
  NotAuthenticatedError,
  QrSessionNotFoundError,
  SubjectNotFoundError,
} from '@/domain/errors'

interface QrSessionRow {
  id: string
  subject_id: string
  laboratory_id: string
  rotation_seconds: number
  opened_at: string
  closes_at: string
  closed_at: string | null
  opened_by: string | null
}

const SESSION_COLUMNS =
  'id, subject_id, laboratory_id, rotation_seconds, opened_at, closes_at, closed_at, opened_by'

function toQrSession(row: QrSessionRow): QrSession {
  return {
    id: row.id,
    subjectId: row.subject_id,
    laboratoryId: row.laboratory_id,
    rotationSeconds: row.rotation_seconds,
    openedAt: row.opened_at,
    closesAt: row.closes_at,
    closedAt: row.closed_at,
    openedBy: row.opened_by,
  }
}

/** Traduce los códigos que lanzan las funciones SQL a errores de dominio en español. */
const RPC_MESSAGES: Record<string, string> = {
  SUBJECT_WITHOUT_LAB: 'La asignatura no tiene un laboratorio asignado.',
  OUTSIDE_CLASS_HOURS: 'La asignatura no tiene clase en este momento: solo se abre una sesión QR en hora de clase.',
  CLASS_CANCELLED: 'La clase de hoy de esta asignatura está suspendida en el calendario.',
  LAB_INACTIVE: 'El laboratorio de la asignatura está cerrado.',
  QR_SESSION_ALREADY_OPEN: 'Ya hay una sesión QR abierta para esta asignatura. Ciérrala antes de abrir otra.',
}

function rpcError(error: { message: string; code?: string } | null): void {
  if (!error) return
  const code = error.message
  switch (code) {
    case 'INVALID_ROTATION_SECONDS':
      throw new InvalidRotationSecondsError()
    case 'SUBJECT_NOT_FOUND':
      throw new SubjectNotFoundError()
    case 'NO_ACTIVE_PERIOD':
      throw new NoActivePeriodError()
    case 'QR_SESSION_NOT_FOUND':
      throw new QrSessionNotFoundError()
    case 'NOT_AUTHENTICATED':
      throw new NotAuthenticatedError()
  }
  if (RPC_MESSAGES[code]) throw new DomainError(code, RPC_MESSAGES[code])
  if (error.code === '42501') throw new NotAuthenticatedError()
  throw new Error(`Supabase: ${error.message}`)
}

interface CurrentTokenJson {
  session_id: string
  closed: boolean
  token?: string
  step?: number
  rotation_seconds?: number
  valid_from?: string
  valid_until?: string
  server_now: string
  closes_at: string
  registered: number
}

interface CheckInJson {
  ok: boolean
  code: string
  reason: string | null
  token_age_seconds: number | null
  check_in?: {
    student_code: string
    student_name: string
    laboratory_name: string
    subject_name: string
    subject_level?: number | null
    subject_parallel?: string | null
    check_in_at: string
  }
}

export function supabaseQrGateway(sb: SupabaseClient): QrGateway {
  return {
    async openSession({ subjectId, rotationSeconds }) {
      const { data, error } = await sb.rpc('qr_open_session', {
        p_subject_id: subjectId,
        p_rotation_seconds: rotationSeconds,
      })
      rpcError(error)
      return toQrSession(data as QrSessionRow)
    },

    async closeSession(sessionId) {
      const { error } = await sb.rpc('qr_close_session', { p_session_id: sessionId })
      rpcError(error)
    },

    async listActiveSessions() {
      const { data, error } = await sb
        .from('qr_sessions')
        .select(SESSION_COLUMNS)
        .is('closed_at', null)
        .gt('closes_at', new Date().toISOString())
        .order('opened_at', { ascending: false })
      rpcError(error)
      return (data as QrSessionRow[]).map(toQrSession)
    },

    async listSessions(range) {
      const { data, error } = await sb
        .from('qr_sessions')
        .select(SESSION_COLUMNS)
        .gte('opened_at', range.from)
        .lte('opened_at', range.to)
        .limit(5000)
      rpcError(error)
      return (data as QrSessionRow[]).map(toQrSession)
    },

    async currentToken(sessionId): Promise<QrDisplayToken> {
      const { data, error } = await sb.rpc('qr_current_token', { p_session_id: sessionId })
      rpcError(error)
      const j = data as CurrentTokenJson
      return {
        sessionId: j.session_id,
        closed: j.closed,
        token: j.token ?? null,
        step: j.step ?? null,
        rotationSeconds: j.rotation_seconds ?? null,
        validFrom: j.valid_from ?? null,
        validUntil: j.valid_until ?? null,
        serverNow: j.server_now,
        closesAt: j.closes_at,
        registeredCount: j.registered,
      }
    },

    async checkInWithToken(input): Promise<ScanOutcome> {
      const { data, error } = await sb.rpc('qr_check_in', {
        p_token: input.token,
        p_student_code: input.studentCode,
        p_first_name: input.firstName ?? null,
        p_last_name: input.lastName ?? null,
        p_career_id: input.careerId ?? null,
      })
      // Un error aquí es técnico (red, servidor), nunca de negocio
      if (error) throw new Error(`No se pudo contactar al servidor: ${error.message}`)
      const j = data as CheckInJson
      const result = isScanResult(j.code) ? j.code : 'invalid'
      return {
        ok: j.ok,
        result,
        reason: j.reason,
        message: scanMessage(result, j.reason),
        tokenAgeSeconds: j.token_age_seconds,
        checkIn: j.check_in
          ? {
              studentCode: j.check_in.student_code,
              studentName: j.check_in.student_name,
              laboratoryName: j.check_in.laboratory_name,
              subjectName: j.check_in.subject_name,
              subjectLabel: subjectLabel({
                name: j.check_in.subject_name,
                level: j.check_in.subject_level ?? null,
                parallel: j.check_in.subject_parallel ?? null,
              }),
              checkInAt: j.check_in.check_in_at,
            }
          : undefined,
      }
    },

    async listScanAttempts(range) {
      const { data, error } = await sb
        .from('scan_attempts')
        .select('id, session_id, student_id, result, detail, token_step, token_age_seconds, created_at')
        .gte('created_at', range.from)
        .lte('created_at', range.to)
        .order('created_at', { ascending: false })
        .limit(10000)
      rpcError(error)
      return (data ?? []).map(
        (r): ScanAttempt => ({
          id: r.id,
          sessionId: r.session_id,
          studentId: r.student_id,
          result: r.result,
          detail: r.detail,
          tokenStep: r.token_step,
          tokenAgeSeconds: r.token_age_seconds,
          createdAt: r.created_at,
        }),
      )
    },
  }
}
