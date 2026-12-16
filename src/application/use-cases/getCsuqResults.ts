/**
 * Caso de uso del administrador: respuestas de la encuesta CSUQ con el
 * puntaje de cada participante y el resumen agregado (medias vs. normas,
 * alfa de Cronbach y medias por ítem).
 */
import type { CsuqResponseView, CsuqSettings, Ports } from '../ports'
import { csuqParticipantScores, csuqSummary, type CsuqScores, type CsuqSummary } from '@/domain/csuq'

export interface CsuqResultRow extends CsuqResponseView {
  scores: CsuqScores
}

export interface CsuqResults {
  settings: CsuqSettings
  rows: CsuqResultRow[]
  summary: CsuqSummary
}

export function makeGetCsuqResults(ports: Pick<Ports, 'survey'>) {
  return async function getCsuqResults(): Promise<CsuqResults> {
    const [settings, responses] = await Promise.all([
      ports.survey.getSettings(),
      ports.survey.listResponses(),
    ])
    const rows = [...responses]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ ...r, scores: csuqParticipantScores(r.answers) }))
    return { settings, rows, summary: csuqSummary(rows.map((r) => r.answers)) }
  }
}
