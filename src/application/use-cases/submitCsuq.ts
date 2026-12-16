/**
 * Caso de uso público: el estudiante envía la encuesta CSUQ.
 * Se valida aquí (para no ir al servidor con datos imposibles) y el
 * servidor vuelve a validar todo detrás del puerto SurveyGateway.
 */
import type { CsuqSubmitInput, Ports } from '../ports'
import {
  CSUQ_COMMENT_MAX,
  CSUQ_STATUS_MESSAGES,
  isValidCsuqAnswers,
  normalizeCsuqComment,
  type CsuqSubmitStatus,
} from '@/domain/csuq'
import { normalizeStudentCode } from '@/domain/studentCode'

export interface CsuqSubmitOutcome {
  status: CsuqSubmitStatus
  message: string
}

const outcome = (status: CsuqSubmitStatus): CsuqSubmitOutcome => ({
  status,
  message: CSUQ_STATUS_MESSAGES[status],
})

export function makeSubmitCsuq(ports: Pick<Ports, 'survey'>) {
  return async function submitCsuq(input: CsuqSubmitInput): Promise<CsuqSubmitOutcome> {
    let studentCode: string
    try {
      studentCode = normalizeStudentCode(input.studentCode ?? '')
    } catch {
      return outcome('invalid')
    }
    const comment = normalizeCsuqComment(input.comment)
    if (!isValidCsuqAnswers(input.answers)) return outcome('invalid')
    if (comment !== null && comment.length > CSUQ_COMMENT_MAX) return outcome('invalid')

    const status = await ports.survey.submit({
      studentCode,
      answers: [...input.answers],
      laboratoryId: input.laboratoryId || null,
      comment,
    })
    return outcome(status)
  }
}
