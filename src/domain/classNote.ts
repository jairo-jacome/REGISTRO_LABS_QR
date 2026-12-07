/**
 * Nota de clase: anotación del administrador sobre una clase concreta
 * (una asignatura en una fecha específica del calendario).
 *
 * - type 'cancelled': la clase NO se dictará ese día (lleva el motivo).
 * - type 'note': anotación informativa (traer material, cambio de aula, etc.).
 */
export type ClassNoteType = 'cancelled' | 'note'

export interface ClassNote {
  id: string
  subjectId: string
  /** Fecha concreta de la clase (yyyy-mm-dd). */
  date: string
  type: ClassNoteType
  note: string
  createdAt: string
}
