import type { Ports, SessionView } from '../ports'
import type { Laboratory } from '@/domain/laboratory'
import { occupancyPercent } from '@/domain/laboratory'

export interface LabOccupancy {
  laboratory: Laboratory
  active: number
  percent: number
}

export interface MonitorData {
  sessions: SessionView[]
  occupancy: LabOccupancy[]
}

/**
 * Caso de uso: datos del monitor en vivo — sesiones activas y ocupación por laboratorio.
 */
export function makeGetMonitorData(ports: Pick<Ports, 'records' | 'laboratories'>) {
  return async function getMonitorData(): Promise<MonitorData> {
    const [sessions, labs] = await Promise.all([
      ports.records.listSessions({ onlyActive: true }),
      ports.laboratories.list(),
    ])

    const occupancy = labs.map((laboratory) => {
      const active = sessions.filter((s) => s.laboratory.id === laboratory.id).length
      return { laboratory, active, percent: occupancyPercent(laboratory, active) }
    })

    return { sessions, occupancy }
  }
}
