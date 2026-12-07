/**
 * Horario de práctica de una asignatura.
 * Solo de lunes (1) a viernes (5), entre 07:00 y 20:00 (hay clases que
 * terminan a las 19:00).
 */
export interface ScheduleSlot {
  /** 1 = lunes … 5 = viernes */
  day: number
  /** 'HH:mm' (07:00 – 20:00) */
  startTime: string
  /** 'HH:mm' (07:00 – 20:00) */
  endTime: string
}

export const DAY_NAMES: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  0: 'Domingo',
}

export const DAY_NAMES_SHORT: Record<number, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  0: 'Dom',
}

/** Ventana horaria permitida para las franjas de clase. */
export const SCHEDULE_START = '07:00'
export const SCHEDULE_END = '20:00'
/** Texto para la interfaz: «07:00–20:00». */
export const SCHEDULE_WINDOW_TEXT = `${SCHEDULE_START}–${SCHEDULE_END}`

/** Horas disponibles para los selects de horario: 07:00 a 20:00. */
export const SCHEDULE_HOURS: string[] = Array.from({ length: 14 }, (_, i) => {
  const h = i + 7
  return `${h.toString().padStart(2, '0')}:00`
})

export function formatSlot(slot: ScheduleSlot): string {
  return `${DAY_NAMES_SHORT[slot.day] ?? '?'} ${slot.startTime}–${slot.endTime}`
}

export function formatSchedule(slots: ScheduleSlot[]): string {
  if (slots.length === 0) return 'Sin horario'
  return slots.map(formatSlot).join(' · ')
}

/** Franja de hoy (si la asignatura tiene práctica hoy): para «hasta qué hora». */
export function slotForDate(slots: ScheduleSlot[], date: Date = new Date()): ScheduleSlot | null {
  const jsDay = date.getDay() // 0=domingo … 6=sábado
  return slots.find((s) => s.day === jsDay) ?? null
}

/** 'HH:mm' de una fecha local. */
function timeOf(date: Date): string {
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}

/**
 * Franja EN CURSO en este momento (con tolerancia de ingreso anticipado).
 * Es la regla de «solo se puede registrar en hora de clase».
 */
export function slotInProgress(
  slots: ScheduleSlot[],
  now: Date = new Date(),
  earlyMinutes = 15,
): ScheduleSlot | null {
  const jsDay = now.getDay()
  const early = new Date(now.getTime() + earlyMinutes * 60_000)
  return (
    slots.find((s) => {
      if (s.day !== jsDay) return false
      // puede ingresar desde `earlyMinutes` antes del inicio y hasta el fin
      return timeOf(early) >= s.startTime && timeOf(now) < s.endTime
    }) ?? null
  )
}

/** Fin (Date local) de la franja correspondiente a la fecha del ingreso. */
export function slotEndAt(slot: ScheduleSlot, onDate: Date): Date {
  const [h, m] = slot.endTime.split(':').map(Number)
  const end = new Date(onDate)
  end.setHours(h, m, 0, 0)
  return end
}

export function isValidSlot(slot: ScheduleSlot): boolean {
  return (
    slot.day >= 1 &&
    slot.day <= 5 &&
    /^\d{2}:\d{2}$/.test(slot.startTime) &&
    /^\d{2}:\d{2}$/.test(slot.endTime) &&
    slot.startTime >= SCHEDULE_START &&
    slot.endTime <= SCHEDULE_END &&
    slot.startTime < slot.endTime
  )
}
