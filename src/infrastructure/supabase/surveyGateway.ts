/**
 * Adaptador Supabase del puerto SurveyGateway (encuesta CSUQ temporal).
 * El envío público usa las RPC SECURITY DEFINER de
 * supabase/migrations/csuq_survey.sql (anon no tiene acceso a las
 * tablas); el administrador lee y modifica las tablas con RLS.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CsuqResponseView, CsuqSettings, SurveyGateway } from '@/application/ports'
import { isCsuqSubmitStatus, type CsuqAnswer } from '@/domain/csuq'
import { NotAuthenticatedError } from '@/domain/errors'

interface SettingsRow {
  csuq_open: boolean
  require_usage: boolean
  updated_at: string | null
}

/** PostgREST devuelve una relación muchos-a-uno como objeto (o arreglo según la versión). */
type One<T> = T | T[] | null

interface ResponseRow {
  id: string
  student_id: string
  laboratory_id: string | null
  answers: CsuqAnswer[]
  comment: string | null
  usage_count: number
  created_at: string
  students: One<{ student_code: string; careers: One<{ name: string }> }>
  laboratories: One<{ code: string }>
}

const one = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

const SETTINGS_COLUMNS = 'csuq_open, require_usage, updated_at'

function check(error: { message: string; code?: string } | null): void {
  if (!error) return
  if (error.code === '42501') throw new NotAuthenticatedError()
  throw new Error(`Supabase: ${error.message}`)
}

const toSettings = (row: SettingsRow | null): CsuqSettings => ({
  open: row?.csuq_open ?? false,
  requireUsage: row?.require_usage ?? true,
  updatedAt: row?.updated_at ?? null,
})

export function supabaseSurveyGateway(sb: SupabaseClient): SurveyGateway {
  return {
    async isOpen() {
      const { data, error } = await sb.rpc('csuq_status')
      if (error) throw new Error(`No se pudo contactar al servidor: ${error.message}`)
      return data === true
    },

    async submit(input) {
      const { data, error } = await sb.rpc('csuq_submit', {
        p_student_code: input.studentCode,
        p_answers: input.answers,
        p_laboratory_id: input.laboratoryId ?? null,
        p_comment: input.comment ?? null,
      })
      // Un error aquí es técnico (red, servidor), nunca de negocio
      if (error) throw new Error(`No se pudo contactar al servidor: ${error.message}`)
      return isCsuqSubmitStatus(data) ? data : 'invalid'
    },

    async getSettings() {
      const { data, error } = await sb.from('survey_settings').select(SETTINGS_COLUMNS).eq('id', 1).maybeSingle()
      check(error)
      return toSettings(data as SettingsRow | null)
    },

    async updateSettings(patch) {
      const changes: Partial<Pick<SettingsRow, 'csuq_open' | 'require_usage'>> = {}
      if (patch.open !== undefined) changes.csuq_open = patch.open
      if (patch.requireUsage !== undefined) changes.require_usage = patch.requireUsage
      const { data, error } = await sb
        .from('survey_settings')
        .update(changes)
        .eq('id', 1)
        .select(SETTINGS_COLUMNS)
        .maybeSingle()
      check(error)
      if (!data) throw new Error('No se encontró la configuración de la encuesta: ejecuta csuq_survey.sql.')
      return toSettings(data as SettingsRow)
    },

    async listResponses() {
      const { data, error } = await sb
        .from('csuq_responses')
        .select(
          'id, student_id, laboratory_id, answers, comment, usage_count, created_at, ' +
            'students(student_code, careers(name)), laboratories(code)',
        )
        .order('created_at', { ascending: false })
        .limit(5000)
      check(error)
      return ((data ?? []) as unknown as ResponseRow[]).map((r): CsuqResponseView => {
        const student = one(r.students)
        return {
          id: r.id,
          studentId: r.student_id,
          studentCode: student?.student_code ?? '—',
          careerName: one(student?.careers ?? null)?.name ?? null,
          laboratoryId: r.laboratory_id,
          laboratoryCode: one(r.laboratories)?.code ?? null,
          answers: r.answers,
          comment: r.comment,
          usageCount: r.usage_count,
          createdAt: r.created_at,
        }
      })
    },

    async deleteResponse(id) {
      const { error } = await sb.from('csuq_responses').delete().eq('id', id)
      check(error)
    },
  }
}
