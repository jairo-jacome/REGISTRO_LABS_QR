import { useState, type FormEvent } from 'react'
import { AlertCircle, CalendarRange, CheckCircle2, Trash2 } from 'lucide-react'
import { useApp } from '../app/AppContext'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Spinner,
} from '../components/primitives'

const formatDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export function PeriodosPage() {
  const app = useApp()
  const { data: periods, loading, reload } = useLiveQuery(() => app.listPeriods(), [], { live: true })

  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (endDate <= startDate) {
      setError('La fecha de fin debe ser posterior a la de inicio.')
      return
    }
    setSaving(true)
    try {
      await app.createPeriod({ name: name.trim(), startDate, endDate })
      setName('')
      setStartDate('')
      setEndDate('')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear el período.')
    } finally {
      setSaving(false)
    }
  }

  async function handleActivate(id: string) {
    await app.activatePeriod(id)
    await reload()
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`¿Eliminar el período «${name}»? Esta acción no se puede deshacer.`)) return
    try {
      await app.deletePeriod(id)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar el período.')
    }
  }

  return (
    <div>
      <PageHeader
        title="Períodos académicos"
        subtitle="Crea el período (desde – hasta) y actívalo: todos los registros se asocian al período activo."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-2">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
            <CalendarRange className="size-4 text-primary" />
            Nuevo período
          </h2>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <Field label="Nombre" required hint="Ej. Marzo - Julio 2026">
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Desde" required>
                <Input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </Field>
              <Field label="Hasta" required>
                <Input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </Field>
            </div>
            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? 'Guardando…' : 'Crear período'}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-3">
          <h2 className="px-6 pt-6 pb-2 text-sm font-semibold text-ink">Períodos registrados</h2>
          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : !periods || periods.length === 0 ? (
            <EmptyState message="Aún no hay períodos. Crea el primero." />
          ) : (
            <div className="space-y-3 px-6 pb-6">
              {periods.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-lg border px-4 py-3 ${
                    p.isActive ? 'border-success bg-success-soft/40' : 'border-line'
                  }`}
                >
                  <div>
                    <p className="flex items-center gap-2 font-medium text-ink">
                      {p.name}
                      {p.isActive && (
                        <Badge tone="success">
                          <CheckCircle2 className="size-3" />
                          Período activo
                        </Badge>
                      )}
                    </p>
                    <p className="mt-0.5 text-sm text-ink-soft">
                      {formatDate(p.startDate)} — {formatDate(p.endDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!p.isActive && (
                      <Button
                        variant="outline"
                        className="h-8 px-3 text-xs"
                        onClick={() => void handleActivate(p.id)}
                      >
                        Activar
                      </Button>
                    )}
                    {!p.isActive && (
                      <Button
                        variant="danger"
                        className="h-8 px-2.5 text-xs"
                        onClick={() => void handleDelete(p.id, p.name)}
                        title="Eliminar período"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
