import { useMemo, useState } from 'react'
import {
  AlertCircle,
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  RotateCcw,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import { useApp } from '../app/AppContext'
import type { CalendarClass } from '@/application/use-cases/getWeekSchedule'
import { DAY_NAMES } from '@/domain/schedule'
import { addDays, toIsoDate } from '@/domain/week'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { Badge, Button, Card, EmptyState, Field, PageHeader, Select, Spinner } from '../components/primitives'
import { cn } from '../lib/cn'

const todayISO = () => toIsoDate(new Date())

const formatDateEs = (isoDate: string) => {
  const [, m, d] = isoDate.split('-')
  return `${d}/${m}`
}

const formatRange = (monday: string, friday: string) => {
  const f = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString('es-EC', { day: 'numeric', month: 'long' })
  return `${f(monday)} — ${f(friday)} de ${new Date(`${friday}T12:00:00`).getFullYear()}`
}

export function CalendarioPage() {
  const app = useApp()
  const [anchor, setAnchor] = useState(todayISO())
  const [labFilter, setLabFilter] = useState('')

  const { data: week, loading, error: loadError, reload } = useLiveQuery(
    () => app.getWeekSchedule(anchor),
    [anchor],
  )

  // ---------- modal de clase ----------
  const [selected, setSelected] = useState<CalendarClass | null>(null)
  const [reason, setReason] = useState('')
  const [noteText, setNoteText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Mantiene el modal sincronizado tras guardar/quitar notas
  const selectedFresh = useMemo(() => {
    if (!selected || !week) return selected
    return (
      week.labs
        .flatMap((l) => l.classes)
        .find(
          (c) =>
            c.subjectId === selected.subjectId &&
            c.date === selected.date &&
            c.startTime === selected.startTime,
        ) ?? selected
    )
  }, [selected, week])

  function openClass(c: CalendarClass) {
    setSelected(c)
    setReason('')
    setNoteText('')
    setError(null)
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar.')
    } finally {
      setBusy(false)
    }
  }

  const labs = week?.labs ?? []
  const visibleLabs = labFilter ? labs.filter((l) => l.laboratory.id === labFilter) : labs
  const hasAnyClass = labs.some((l) => l.classes.length > 0)
  const today = todayISO()

  return (
    <div>
      <PageHeader
        title="Calendario semanal"
        subtitle="Horario por laboratorio, de lunes a viernes. Haz clic en una clase para suspenderla o dejarle notas."
        actions={
          <Field label="Laboratorio">
            <Select value={labFilter} onChange={(e) => setLabFilter(e.target.value)} className="w-64">
              <option value="">Todos</option>
              {labs.map(({ laboratory }) => (
                <option key={laboratory.id} value={laboratory.id}>
                  {laboratory.name}
                </option>
              ))}
            </Select>
          </Field>
        }
      />

      {/* Navegación de semanas */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" className="h-9 px-3" onClick={() => setAnchor(addDays(anchor, -7))}>
          <ChevronLeft className="size-4" />
          Semana anterior
        </Button>
        <Button variant="outline" className="h-9 px-3" onClick={() => setAnchor(todayISO())}>
          Hoy
        </Button>
        <Button variant="outline" className="h-9 px-3" onClick={() => setAnchor(addDays(anchor, 7))}>
          Semana siguiente
          <ChevronRight className="size-4" />
        </Button>
        {week && (
          <span className="ml-2 text-sm font-semibold text-ink">
            {formatRange(week.monday, week.days[4].date)}
          </span>
        )}
      </div>

      <Card className="overflow-x-auto">
        {loadError ? (
          <div className="flex items-start gap-2 px-6 py-8 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {loadError}
          </div>
        ) : loading || !week ? (
          <div className="flex justify-center py-20">
            <Spinner />
          </div>
        ) : !hasAnyClass ? (
          <EmptyState
            icon={<CalendarDays className="size-8" />}
            message="Aún no hay asignaturas con horario. Créalas en Administración → Asignaturas."
          />
        ) : (
          <table className="w-full min-w-[840px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="w-44 border-b border-line bg-canvas/60 px-4 py-3 text-left text-xs font-semibold tracking-wide text-ink-faint uppercase">
                  Laboratorio
                </th>
                {week.days.map(({ date, day }) => (
                  <th
                    key={date}
                    className={cn(
                      'border-b border-l border-line px-3 py-3 text-center',
                      date === today && 'bg-primary-soft/50',
                    )}
                  >
                    <span className="block text-xs font-semibold tracking-wide text-ink-faint uppercase">
                      {DAY_NAMES[day]}
                    </span>
                    <span
                      className={cn(
                        'text-sm font-bold',
                        date === today ? 'text-primary' : 'text-ink',
                      )}
                    >
                      {formatDateEs(date)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleLabs.map(({ laboratory, classes }) => (
                <tr key={laboratory.id}>
                  <td className="border-b border-line bg-canvas/40 px-4 py-3 align-top">
                    <p className="text-sm font-semibold text-ink">{laboratory.name}</p>
                    <p className="font-mono text-xs text-ink-faint">{laboratory.code}</p>
                    {!laboratory.isActive && (
                      <Badge tone="danger" className="mt-1">
                        Cerrado
                      </Badge>
                    )}
                  </td>
                  {week.days.map(({ date }) => {
                    const dayClasses = classes.filter((c) => c.date === date)
                    return (
                      <td
                        key={date}
                        className={cn(
                          'border-b border-l border-line px-2 py-2 align-top',
                          date === today && 'bg-primary-soft/20',
                        )}
                      >
                        <div className="flex min-h-12 flex-col gap-1.5">
                          {dayClasses.map((c) => (
                            <button
                              key={`${c.subjectId}-${c.startTime}`}
                              type="button"
                              onClick={() => openClass(c)}
                              className={cn(
                                'w-full cursor-pointer rounded-lg border px-2.5 py-1.5 text-left transition-shadow hover:shadow-md',
                                c.cancelled
                                  ? 'border-danger/40 bg-danger-soft'
                                  : 'border-primary/25 bg-primary-soft/70',
                              )}
                            >
                              <span
                                className={cn(
                                  'block text-xs font-bold',
                                  c.cancelled ? 'text-danger line-through' : 'text-primary',
                                )}
                              >
                                {c.startTime}–{c.endTime}
                              </span>
                              <span
                                className={cn(
                                  'block text-xs font-semibold text-ink',
                                  c.cancelled && 'line-through opacity-60',
                                )}
                              >
                                {c.subjectName}
                              </span>
                              {c.teacherName && (
                                <span className="block truncate text-[11px] text-ink-soft">
                                  {c.teacherName}
                                </span>
                              )}
                              <span className="mt-0.5 flex items-center gap-1.5">
                                {c.cancelled && (
                                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-danger">
                                    <Ban className="size-3" />
                                    Suspendida
                                  </span>
                                )}
                                {c.notes.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-warning">
                                    <StickyNote className="size-3" />
                                    {c.notes.length} nota{c.notes.length > 1 ? 's' : ''}
                                  </span>
                                )}
                              </span>
                            </button>
                          ))}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {/* ---------- Modal de clase ---------- */}
      {selectedFresh && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-line bg-surface p-6 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-ink">{selectedFresh.subjectName}</h2>
                <p className="mt-0.5 text-sm text-ink-soft">
                  {new Date(`${selectedFresh.date}T12:00:00`).toLocaleDateString('es-EC', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}{' '}
                  · {selectedFresh.startTime}–{selectedFresh.endTime}
                </p>
                {selectedFresh.teacherName && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-faint">
                    <GraduationCap className="size-3" />
                    {selectedFresh.teacherName}
                    {selectedFresh.careerName ? ` · ${selectedFresh.careerName}` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="cursor-pointer text-ink-faint hover:text-ink"
                onClick={() => setSelected(null)}
              >
                <X className="size-5" />
              </button>
            </div>

            <hr className="my-4 border-line" />

            {/* Suspensión */}
            {selectedFresh.cancelled ? (
              <div className="rounded-lg bg-danger-soft px-4 py-3">
                <p className="flex items-center gap-1.5 text-sm font-bold text-danger">
                  <Ban className="size-4" />
                  Clase suspendida
                </p>
                {selectedFresh.cancelled.note && (
                  <p className="mt-1 text-sm text-ink">Motivo: {selectedFresh.cancelled.note}</p>
                )}
                <Button
                  variant="outline"
                  className="mt-3 h-8 text-xs"
                  disabled={busy}
                  onClick={() => void run(() => app.removeClassNote(selectedFresh.cancelled!.id))}
                >
                  <RotateCcw className="size-3.5" />
                  Reactivar esta clase
                </Button>
              </div>
            ) : (
              <div>
                <p className="mb-1.5 text-sm font-semibold text-ink">Suspender esta clase</p>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Motivo (ej. feriado, docente en comisión, mantenimiento del laboratorio…)"
                  rows={2}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                <Button
                  variant="danger"
                  className="mt-2 h-9 text-xs"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      app.addClassNote({
                        subjectId: selectedFresh.subjectId,
                        date: selectedFresh.date,
                        type: 'cancelled',
                        note: reason.trim(),
                      }),
                    )
                  }
                >
                  <Ban className="size-3.5" />
                  Suspender clase de este día
                </Button>
              </div>
            )}

            <hr className="my-4 border-line" />

            {/* Notas */}
            <p className="mb-1.5 text-sm font-semibold text-ink">Notas de esta clase</p>
            {selectedFresh.notes.length > 0 && (
              <div className="mb-2 space-y-1.5">
                {selectedFresh.notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start justify-between gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-ink"
                  >
                    <span className="flex items-start gap-1.5">
                      <StickyNote className="mt-0.5 size-3.5 shrink-0 text-warning" />
                      {n.note}
                    </span>
                    <button
                      type="button"
                      className="cursor-pointer text-ink-faint hover:text-danger"
                      disabled={busy}
                      onClick={() => void run(() => app.removeClassNote(n.id))}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Ej. traer mandil, práctica evaluada…"
                className="h-9 flex-1 rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
              <Button
                variant="outline"
                className="h-9 px-3 text-xs"
                disabled={busy || !noteText.trim()}
                onClick={() =>
                  void run(async () => {
                    await app.addClassNote({
                      subjectId: selectedFresh.subjectId,
                      date: selectedFresh.date,
                      type: 'note',
                      note: noteText.trim(),
                    })
                    setNoteText('')
                  })
                }
              >
                <StickyNote className="size-3.5" />
                Agregar
              </Button>
            </div>

            {error && (
              <div className="mt-3 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
