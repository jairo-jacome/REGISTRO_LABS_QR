import type { Ports, SessionFilter, SessionView } from '../ports'

/**
 * Caso de uso: reporte de sesiones por rango de fechas y laboratorio.
 */
export function makeGetSessionsReport(ports: Pick<Ports, 'records'>) {
  return async function getSessionsReport(filter: SessionFilter): Promise<SessionView[]> {
    return ports.records.listSessions(filter)
  }
}
