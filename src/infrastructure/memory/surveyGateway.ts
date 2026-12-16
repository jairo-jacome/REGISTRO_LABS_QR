/**
 * Encuesta CSUQ in-memory: emula en el navegador (modo demo) y en las
 * pruebas lo que hacen csuq_status() y csuq_submit() de
 * supabase/migrations/csuq_survey.sql, con los mismos estados.
 */
import type { Clock, CsuqResponseView, CsuqSettings, SurveyGateway } from '@/application/ports'
import { CSUQ_COMMENT_MAX, isValidCsuqAnswers, normalizeCsuqComment } from '@/domain/csuq'
import { NotAuthenticatedError } from '@/domain/errors'
import type { MemoryStore, StoredSurveySettings } from './store'
import { newId } from './store'

export interface MemorySurveyDeps {
  store: MemoryStore
  clock: Clock
  /** Usuario autenticado (técnico/docente) o null si es anónimo. */
  currentUserId: () => string | null
}

const toSettings = (s: StoredSurveySettings): CsuqSettings => ({
  open: s.open,
  requireUsage: s.requireUsage,
  updatedAt: s.updatedAt,
})

export function memorySurveyGateway({ store, clock, currentUserId }: MemorySurveyDeps): SurveyGateway {
  const requireUser = () => {
    if (!currentUserId()) throw new NotAuthenticatedError()
  }

  return {
    async isOpen() {
      return store.read().surveySettings.open
    },

    async submit(input) {
      return store.write((db) => {
        if (!db.surveySettings.open) return 'closed'
        const code = (input.studentCode ?? '').trim()
        const comment = normalizeCsuqComment(input.comment)
        if (!/^\d{4,6}$/.test(code)) return 'invalid'
        if (!isValidCsuqAnswers(input.answers)) return 'invalid'
        if (comment !== null && comment.length > CSUQ_COMMENT_MAX) return 'invalid'
        const labId = input.laboratoryId || null
        if (labId && !db.laboratories.some((l) => l.id === labId)) return 'invalid'

        const student = db.students.find((s) => s.studentCode === code)
        if (!student) return 'not_registered'
        if (db.csuqResponses.some((r) => r.studentId === student.id)) return 'already_answered'

        const usageCount = db.records.filter((r) => r.studentId === student.id).length
        if (db.surveySettings.requireUsage && usageCount === 0) return 'no_usage'

        db.csuqResponses.push({
          id: newId(),
          studentId: student.id,
          laboratoryId: labId,
          answers: [...input.answers],
          comment,
          usageCount,
          createdAt: clock.now().toISOString(),
        })
        return 'ok'
      })
    },

    async getSettings() {
      requireUser()
      return toSettings(store.read().surveySettings)
    },

    async updateSettings(patch) {
      requireUser()
      return store.write((db) => {
        if (patch.open !== undefined) db.surveySettings.open = patch.open
        if (patch.requireUsage !== undefined) db.surveySettings.requireUsage = patch.requireUsage
        db.surveySettings.updatedAt = clock.now().toISOString()
        return toSettings(db.surveySettings)
      })
    },

    async listResponses() {
      requireUser()
      const db = store.read()
      return db.csuqResponses.map((r): CsuqResponseView => {
        const student = db.students.find((s) => s.id === r.studentId)
        const career = db.careers.find((c) => c.id === student?.careerId)
        const lab = db.laboratories.find((l) => l.id === r.laboratoryId)
        return {
          id: r.id,
          studentId: r.studentId,
          studentCode: student?.studentCode ?? '—',
          careerName: career?.name ?? null,
          laboratoryId: r.laboratoryId,
          laboratoryCode: lab?.code ?? null,
          answers: [...r.answers],
          comment: r.comment,
          usageCount: r.usageCount,
          createdAt: r.createdAt,
        }
      })
    },

    async deleteResponse(id) {
      requireUser()
      store.write((db) => {
        db.csuqResponses = db.csuqResponses.filter((r) => r.id !== id)
      })
    },
  }
}
