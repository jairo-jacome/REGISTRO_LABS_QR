import { Activity, Clock, GraduationCap, TrendingUp } from 'lucide-react'
import { useApp } from '../app/AppContext'
import { formatDuration } from '@/domain/usageRecord'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { Badge, Card, EmptyState, PageHeader, Spinner, Table, Td, Th } from '../components/primitives'
import { formatTime } from '../lib/format'
import { MethodBadge } from '../components/MethodBadge'

export function DashboardPage() {
  const app = useApp()
  const { data, loading } = useLiveQuery(() => app.getDashboardStats(), [], { live: true })

  if (loading || !data) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  const maxByLab = Math.max(1, ...data.sessionsByLabToday.map((l) => l.count))

  const stats = [
    {
      label: 'En laboratorios ahora',
      value: data.activeNow,
      icon: Activity,
      tone: 'text-success bg-success-soft',
    },
    {
      label: 'Registros de hoy',
      value: data.todaySessions,
      icon: TrendingUp,
      tone: 'text-primary bg-primary-soft',
    },
    {
      label: 'Estudiantes registrados',
      value: data.totalStudents,
      icon: GraduationCap,
      tone: 'text-warning bg-warning-soft',
    },
    {
      label: 'Duración promedio hoy',
      value: data.avgDurationToday > 0 ? formatDuration(data.avgDurationToday) : '—',
      icon: Clock,
      tone: 'text-ink-soft bg-canvas',
    },
  ]

  return (
    <div>
      <PageHeader
        title="Panel general"
        subtitle="Resumen del uso de laboratorios de hoy, actualizado en tiempo real."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <Card key={label} className="p-5">
            <div className={`mb-3 inline-flex rounded-lg p-2.5 ${tone}`}>
              <Icon className="size-5" />
            </div>
            <p className="text-2xl font-bold text-ink">{value}</p>
            <p className="mt-0.5 text-sm text-ink-soft">{label}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold text-ink">Uso por laboratorio (hoy)</h2>
          {data.sessionsByLabToday.length === 0 ? (
            <EmptyState message="Aún no hay registros hoy." />
          ) : (
            <div className="space-y-4">
              {data.sessionsByLabToday.map((lab) => (
                <div key={lab.labName}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium text-ink">{lab.labName}</span>
                    <span className="text-ink-soft">{lab.count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-canvas">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(lab.count / maxByLab) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-3">
          <h2 className="px-6 pt-6 pb-2 text-sm font-semibold text-ink">Últimos registros de hoy</h2>
          {data.recentSessions.length === 0 ? (
            <EmptyState message="Sin actividad todavía." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Estudiante</Th>
                  <Th>Laboratorio</Th>
                  <Th>Ingreso</Th>
                  <Th>Método</Th>
                  <Th>Estado</Th>
                </tr>
              </thead>
              <tbody>
                {data.recentSessions.map((s) => (
                  <tr key={s.id}>
                    <Td>
                      <span className="font-medium">{s.student.fullName}</span>
                      <span className="block text-xs text-ink-faint">{s.student.studentCode}</span>
                    </Td>
                    <Td>{s.laboratory.name}</Td>
                    <Td>{formatTime(s.checkInAt)}</Td>
                    <Td>
                      <MethodBadge method={s.checkinMethod} />
                    </Td>
                    <Td>
                      {s.checkOutAt === null ? (
                        <Badge tone="success">En curso</Badge>
                      ) : (
                        <Badge tone="neutral">Salió {formatTime(s.checkOutAt)}</Badge>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  )
}
