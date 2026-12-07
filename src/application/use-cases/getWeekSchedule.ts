import type { Ports } from '../ports'
import { subjectLabel } from '@/domain/catalog'
import type { Laboratory } from '@/domain/laboratory'
import type { ClassNote } from '@/domain/classNote'
import { mondayOf, weekDates } from '@/domain/week'

/** Una clase concreta del calendario: asignatura + fecha + franja. */
export interface CalendarClass {
  subjectId: string
  /** Etiqueta inequívoca: nombre + PAO + paralelo. */
  subjectName: string
  teacherName: string | null
  careerName: string | null
  laboratoryId: string
  /** Fecha concreta (yyyy-mm-dd). */
  date: string
  startTime: string
  endTime: string
  /** Si la clase fue suspendida ese día, la nota con el motivo. */
  cancelled: ClassNote | null
  /** Anotaciones informativas de esa clase ese día. */
  notes: ClassNote[]
}

export interface WeekSchedule {
  /** Lunes de la semana mostrada. */
  monday: string
  /** Las 5 fechas de lunes a viernes. */
  days: { date: string; day: number }[]
  /** Una fila por laboratorio con sus clases de la semana. */
  labs: { laboratory: Laboratory; classes: CalendarClass[] }[]
}

/**
 * Caso de uso: calendario semanal (lunes a viernes) por laboratorio.
 * Cruza los horarios de las asignaturas con las fechas reales de la
 * semana y les adjunta las suspensiones y notas de cada fecha.
 */
export function makeGetWeekSchedule(
  ports: Pick<Ports, 'catalog' | 'laboratories' | 'classNotes'>,
) {
  return async function getWeekSchedule(anyDateOfWeek: string): Promise<WeekSchedule> {
    const monday = mondayOf(anyDateOfWeek)
    const days = weekDates(monday)
    const friday = days[4].date

    const [subjects, teachers, careers, laboratories, notes] = await Promise.all([
      ports.catalog.listSubjects(),
      ports.catalog.listTeachers(),
      ports.catalog.listCareers(),
      ports.laboratories.list(),
      ports.classNotes.listBetween(monday, friday),
    ])

    const teacherName = (id: string | null) =>
      teachers.find((t) => t.id === id)?.fullName ?? null
    const careerName = (id: string | null) => careers.find((c) => c.id === id)?.name ?? null

    const classes: CalendarClass[] = []
    for (const subject of subjects) {
      if (!subject.laboratoryId) continue
      for (const slot of subject.schedule) {
        const dayInfo = days.find((d) => d.day === slot.day)
        if (!dayInfo) continue
        const dayNotes = notes.filter(
          (n) => n.subjectId === subject.id && n.date === dayInfo.date,
        )
        classes.push({
          subjectId: subject.id,
          subjectName: subjectLabel(subject),
          teacherName: teacherName(subject.teacherId),
          careerName: careerName(subject.careerId),
          laboratoryId: subject.laboratoryId,
          date: dayInfo.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          cancelled: dayNotes.find((n) => n.type === 'cancelled') ?? null,
          notes: dayNotes.filter((n) => n.type === 'note'),
        })
      }
    }

    classes.sort((a, b) => a.startTime.localeCompare(b.startTime))

    return {
      monday,
      days,
      labs: laboratories.map((laboratory) => ({
        laboratory,
        classes: classes.filter((c) => c.laboratoryId === laboratory.id),
      })),
    }
  }
}
