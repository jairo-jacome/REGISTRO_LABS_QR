/**
 * Utilidades de semana laboral (lunes a viernes) sobre fechas locales
 * en formato yyyy-mm-dd, sin depender de zonas horarias del navegador.
 */

export function toIsoDate(date: Date): string {
  const m = (date.getMonth() + 1).toString().padStart(2, '0')
  const d = date.getDate().toString().padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

export function fromIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0)
}

export function addDays(isoDate: string, days: number): string {
  const date = fromIsoDate(isoDate)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

/** Lunes de la semana a la que pertenece la fecha (sábado/domingo → lunes siguiente no: lunes de esa misma semana). */
export function mondayOf(isoDate: string): string {
  const date = fromIsoDate(isoDate)
  const day = date.getDay() // 0=domingo … 6=sábado
  const diff = (day + 6) % 7 // lunes=0 … domingo=6
  date.setDate(date.getDate() - diff)
  return toIsoDate(date)
}

/** Las 5 fechas (lunes a viernes) de la semana del lunes indicado. */
export function weekDates(monday: string): { date: string; day: number }[] {
  return [0, 1, 2, 3, 4].map((offset) => ({
    date: addDays(monday, offset),
    day: offset + 1, // 1=lunes … 5=viernes
  }))
}
