import type { Ports, SessionView } from '../ports'
import { sessionDurationMinutes } from '@/domain/usageRecord'

export interface DashboardStats {
  activeNow: number
  todaySessions: number
  totalStudents: number
  avgDurationToday: number
  busiestLab: { name: string; sessions: number } | null
  recentSessions: SessionView[]
  sessionsByLabToday: { labName: string; count: number }[]
}

/**
 * Caso de uso: estadísticas del panel principal.
 */
export function makeGetDashboardStats(ports: Pick<Ports, 'records' | 'students'> & Partial<Pick<Ports, 'clock'>>) {
  return async function getDashboardStats(): Promise<DashboardStats> {
    const startOfDay = ports.clock?.now() ?? new Date()
    startOfDay.setHours(0, 0, 0, 0)

    const [todaySessions, activeSessions, totalStudents] = await Promise.all([
      ports.records.listSessions({ from: startOfDay.toISOString() }),
      ports.records.listSessions({ onlyActive: true }),
      ports.students.count(),
    ])

    const byLab = new Map<string, { labName: string; count: number }>()
    for (const s of todaySessions) {
      const entry = byLab.get(s.laboratory.id) ?? { labName: s.laboratory.name, count: 0 }
      entry.count++
      byLab.set(s.laboratory.id, entry)
    }
    const sessionsByLabToday = [...byLab.values()].sort((a, b) => b.count - a.count)
    const busiest = sessionsByLabToday[0]

    const finishedToday = todaySessions.filter((s) => s.checkOutAt !== null)
    const avgDurationToday =
      finishedToday.length === 0
        ? 0
        : Math.round(
            finishedToday.reduce((acc, s) => acc + sessionDurationMinutes(s), 0) /
              finishedToday.length,
          )

    return {
      activeNow: activeSessions.length,
      todaySessions: todaySessions.length,
      totalStudents,
      avgDurationToday,
      busiestLab: busiest ? { name: busiest.labName, sessions: busiest.count } : null,
      recentSessions: todaySessions
        .slice()
        .sort((a, b) => b.checkInAt.localeCompare(a.checkInAt))
        .slice(0, 8),
      sessionsByLabToday,
    }
  }
}
