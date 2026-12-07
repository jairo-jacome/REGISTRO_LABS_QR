export interface Laboratory {
  id: string
  code: string
  name: string
  location: string | null
  capacity: number
  isActive: boolean
}

export function hasFreeSpots(lab: Laboratory, activeSessions: number): boolean {
  return activeSessions < lab.capacity
}

export function occupancyPercent(lab: Laboratory, activeSessions: number): number {
  if (lab.capacity <= 0) return 0
  return Math.min(100, Math.round((activeSessions / lab.capacity) * 100))
}
