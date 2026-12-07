import type { Ports } from '../ports'
import { slotEndAt, slotForDate } from '@/domain/schedule'

/**
 * Caso de uso: cerrar automáticamente las sesiones cuya clase ya terminó.
 *
 * Para cada sesión activa se busca la franja de horario de su asignatura
 * correspondiente al día del ingreso; si la hora de fin ya pasó, se
 * registra la salida con ESA hora (no con la actual), de modo que la
 * duración refleje la clase real.
 *
 * Se ejecuta al cargar el panel y el monitor (y existe además una tarea
 * pg_cron en la base de datos que hace lo mismo cada 5 minutos aunque
 * nadie tenga la aplicación abierta).
 */
export function makeCloseExpiredSessions(ports: Pick<Ports, 'records' | 'catalog'> & Partial<Pick<Ports, 'clock'>>) {
  return async function closeExpiredSessions(): Promise<number> {
    const [sessions, subjects] = await Promise.all([
      ports.records.listSessions({ onlyActive: true }),
      ports.catalog.listSubjects(),
    ])

    const now = ports.clock?.now() ?? new Date()
    let closed = 0

    for (const session of sessions) {
      if (!session.subjectId) continue
      const subject = subjects.find((s) => s.id === session.subjectId)
      if (!subject) continue

      const checkInDate = new Date(session.checkInAt)
      const slot = slotForDate(subject.schedule, checkInDate)
      if (!slot) continue

      const end = slotEndAt(slot, checkInDate)
      if (now > end) {
        await ports.records.checkOut(session.id, end.toISOString(), 'auto')
        closed++
      }
    }

    return closed
  }
}
