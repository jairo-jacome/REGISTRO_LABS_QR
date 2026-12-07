import { useState, type FormEvent } from 'react'
import { AlertCircle, MapPin, Microscope, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useApp } from '../app/AppContext'
import type { Laboratory } from '@/domain/laboratory'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Spinner,
} from '../components/primitives'

export function LaboratoriosPage() {
  const app = useApp()
  const { data, loading, reload } = useLiveQuery(() => app.getMonitorData(), [], { live: true })

  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Laboratory | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [capacity, setCapacity] = useState('40')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function resetForm() {
    setEditing(null)
    setShowForm(false)
    setCode('')
    setName('')
    setLocation('')
    setCapacity('40')
    setError(null)
  }

  function startEdit(lab: Laboratory) {
    setEditing(lab)
    setShowForm(true)
    setCode(lab.code)
    setName(lab.name)
    setLocation(lab.location ?? '')
    setCapacity(String(lab.capacity))
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const fields = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        location: location.trim() || null,
        capacity: Number(capacity),
      }
      if (editing) {
        await app.updateLaboratory({ id: editing.id, ...fields })
      } else {
        await app.createLaboratory(fields)
      }
      resetForm()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el laboratorio.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(id: string, isActive: boolean) {
    await app.setLaboratoryActive(id, !isActive)
    await reload()
  }

  async function handleDelete(id: string, labName: string) {
    if (!window.confirm(`¿Eliminar «${labName}»? Esta acción no se puede deshacer.`)) return
    setError(null)
    try {
      await app.deleteLaboratory(id)
      if (editing?.id === id) resetForm()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar el laboratorio.')
      setShowForm(true)
    }
  }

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
        title="Laboratorios"
        subtitle="Catálogo de laboratorios de la facultad y su disponibilidad actual."
        actions={
          <Button
            onClick={() => {
              if (showForm) {
                resetForm()
              } else {
                setShowForm(true)
              }
            }}
          >
            <Plus className="size-4" />
            Agregar laboratorio
          </Button>
        }
      />

      {showForm && (
        <Card className="mb-5 p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">
              {editing ? `Editando: ${editing.name}` : 'Nuevo laboratorio'}
            </h2>
            <Button variant="ghost" className="h-7 px-2 text-xs" onClick={resetForm}>
              <X className="size-3.5" />
              Cancelar
            </Button>
          </div>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <Field label="Código" required hint="Ej. LC-MEC1">
                <Input value={code} onChange={(e) => setCode(e.target.value)} required />
              </Field>
              <Field label="Nombre" required>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Laboratorio de…"
                  required
                />
              </Field>
              <Field label="Ubicación">
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Facultad de Mecánica"
                />
              </Field>
              <Field label="Aforo (capacidad)" required>
                <Input
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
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
            <Button type="submit" disabled={saving}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear laboratorio'}
            </Button>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.occupancy.map(({ laboratory, active, percent }) => (
          <Card key={laboratory.id} className="p-6">
            <div className="flex items-start justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Microscope className="size-5" />
              </div>
              {laboratory.isActive ? (
                percent >= 100 ? (
                  <Badge tone="danger">Lleno</Badge>
                ) : (
                  <Badge tone="success">Disponible</Badge>
                )
              ) : (
                <Badge tone="neutral">Cerrado</Badge>
              )}
            </div>
            <h2 className="mt-4 font-semibold text-ink">{laboratory.name}</h2>
            <p className="mt-0.5 font-mono text-xs text-ink-faint">{laboratory.code}</p>
            {laboratory.location && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-soft">
                <MapPin className="size-3.5" />
                {laboratory.location}
              </p>
            )}
            <div className="mt-4 flex items-end justify-between">
              <span className="text-sm text-ink-soft">Ocupación</span>
              <span className="text-sm font-semibold text-ink">
                {active} / {laboratory.capacity}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
              <div
                className={`h-full rounded-full ${
                  percent >= 90 ? 'bg-danger' : percent >= 70 ? 'bg-warning' : 'bg-success'
                }`}
                style={{ width: `${percent}%` }}
              />
            </div>
            <div className="mt-3 flex gap-1.5">
              <Button
                variant="outline"
                className="h-8 flex-1 text-xs"
                onClick={() => startEdit(laboratory)}
              >
                <Pencil className="size-3.5" />
                Editar
              </Button>
              <Button
                variant="ghost"
                className="h-8 flex-1 text-xs"
                onClick={() => void toggleActive(laboratory.id, laboratory.isActive)}
              >
                {laboratory.isActive ? 'Cerrar' : 'Reabrir'}
              </Button>
              <Button
                variant="danger"
                className="h-8 px-2.5 text-xs"
                onClick={() => void handleDelete(laboratory.id, laboratory.name)}
                title="Eliminar laboratorio"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
