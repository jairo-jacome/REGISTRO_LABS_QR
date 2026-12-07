import { useEffect, useMemo, useState } from 'react'
import { subjectLabel } from '@/domain/catalog'
import { LogOut, MonitorDot } from 'lucide-react'
import { useApp } from '../app/AppContext'
import { formatDuration, sessionDurationMinutes } from '@/domain/usageRecord'
import { slotForDate } from '@/domain/schedule'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Select,
  Spinner,
  Table,
  Td,
  Th,
} from '../components/primitives'
import { formatTime } from '../lib/format'
import { MethodBadge } from '../components/MethodBadge'

export function MonitorPage() {
  const app = useApp()
  const { data, loading, reload } = useLiveQuery(() => app.getMonitorData(), [], { live: true })
  const { data: subjects } = useLiveQuery(() => app.listSubjects(), [], { live: true })

  // Filtros del monitor
  const [labFilter, setLabFilter] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')

  // Refresca la duración mostrada cada 30 segundos
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000)
    return () => clearInterval(id)
  }, [])

  const [pendingId, setPendingId] = useState<string | null>(null)

  async function handleCheckOut(recordId: string) {
    setPendingId(recordId)
    try {
      await app.checkOut(recordId)
      await reload()
    } finally {
      setPendingId(null)
    }
  }

  /** «Hasta qué hora»: fin de la franja de HOY del horario de la asignatura. */
  const untilTime = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of subjects ?? []) {
      const slot = slotForDate(s.schedule)
      if (slot) map.set(s.id, slot.endTime)
    }
    return (subjectId: string | null) => (subjectId ? (map.get(subjectId) ?? null) : null)
  }, [subjects])

  const sessions = useMemo(() => {
    let list = data?.sessions ?? []
    if (labFilter) list = list.filter((s) => s.laboratory.id === labFilter)
    if (subjectFilter) list = list.filter((s) => s.subjectId === subjectFilter)
    return list
  }, [data, labFilter, subjectFilter])

  if (loading || !data) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Monitor en vivo"
        subtitle="Quiénes están en cada laboratorio y hasta qué hora tienen, actualizado en tiempo real."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data.occupancy.map(({ laboratory, active, percent }) => (
          <button
            key={laboratory.id}
            type="button"
            onClick={() => setLabFilter(labFilter === laboratory.id ? '' : laboratory.id)}
            className="cursor-pointer text-left"
          >
            <Card
              className={`p-5 transition-shadow ${laboratory.isActive ? '' : 'opacity-55'} ${
                labFilter === laboratory.id ? 'ring-2 ring-primary' : 'hover:shadow-md'
              }`}
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{laboratory.name}</p>
                {!laboratory.isActive && <Badge tone="danger">Cerrado</Badge>}
              </div>
              <p className="text-2xl font-bold text-ink">
                {active}
                <span className="text-base font-medium text-ink-faint"> / {laboratory.capacity}</span>
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-canvas">
                <div
                  className={`h-full rounded-full transition-all ${
                    percent >= 90 ? 'bg-danger' : percent >= 70 ? 'bg-warning' : 'bg-success'
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-ink-faint">{percent}% de ocupación</p>
            </Card>
          </button>
        ))}
      </div>

      <Card className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-4 px-6 pt-6 pb-2">
          <h2 className="text-sm font-semibold text-ink">
            Sesiones activas ({sessions.length})
          </h2>
          <div className="flex w-full flex-wrap gap-3 sm:w-auto">
            <Field label="Laboratorio">
              <Select
                value={labFilter}
                onChange={(e) => setLabFilter(e.target.value)}
                className="h-9 w-full sm:w-56"
              >
                <option value="">Todos</option>
                {data.occupancy.map(({ laboratory }) => (
                  <option key={laboratory.id} value={laboratory.id}>
                    {laboratory.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Asignatura">
              <Select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="h-9 w-full sm:w-56"
              >
                <option value="">Todas</option>
                {(subjects ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {subjectLabel(s)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
        {sessions.length === 0 ? (
          <EmptyState
            icon={<MonitorDot className="size-8" />}
            message="No hay estudiantes en los laboratorios con esos filtros."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Estudiante</Th>
                <Th>Laboratorio</Th>
                <Th>Asignatura</Th>
                <Th>Docente</Th>
                <Th>Ingreso</Th>
                <Th>Método</Th>
                <Th>Hasta</Th>
                <Th>Tiempo</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => {
                const until = untilTime(s.subjectId)
                return (
                  <tr key={s.id} className="hover:bg-canvas/60">
                    <Td>
                      <span className="font-medium">{s.student.fullName}</span>
                      <span className="block text-xs text-ink-faint">
                        {s.student.studentCode}
                        {s.student.careerName ? ` · ${s.student.careerName}` : ''}
                      </span>
                    </Td>
                    <Td>{s.laboratory.name}</Td>
                    <Td>{s.subjectLabel ?? '—'}</Td>
                    <Td>{s.teacherName ?? '—'}</Td>
                    <Td>{formatTime(s.checkInAt)}</Td>
                    <Td>
                      <MethodBadge method={s.checkinMethod} />
                    </Td>
                    <Td>
                      {until ? (
                        <Badge tone="warning">{until}</Badge>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </Td>
                    <Td>
                      <Badge tone="primary">{formatDuration(sessionDurationMinutes(s))}</Badge>
                    </Td>
                    <Td className="text-right">
                      <Button
                        variant="danger"
                        className="h-8 px-3 text-xs"
                        disabled={pendingId === s.id}
                        onClick={() => void handleCheckOut(s.id)}
                      >
                        <LogOut className="size-3.5" />
                        Salida
                      </Button>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  )
}
