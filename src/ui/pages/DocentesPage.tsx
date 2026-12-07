import { useMemo, useState, type FormEvent } from 'react'
import { subjectLabel } from '@/domain/catalog'
import { AlertCircle, Pencil, Trash2, UserSquare2, X } from 'lucide-react'
import { useApp } from '../app/AppContext'
import type { Teacher } from '@/domain/catalog'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Table,
  Td,
  Th,
} from '../components/primitives'
import { cn } from '../lib/cn'

export function DocentesPage() {
  const app = useApp()
  const { data: teachers, loading, reload } = useLiveQuery(() => app.listTeachers(), [], { live: true })
  const { data: subjects, reload: reloadSubjects } = useLiveQuery(() => app.listSubjects(), [], { live: true })
  const { data: careers } = useLiveQuery(() => app.listCareers(), [])

  const [editing, setEditing] = useState<Teacher | null>(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [careerId, setCareerId] = useState('')
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const careerName = (id: string | null) => (careers ?? []).find((c) => c.id === id)?.name ?? '—'
  const teacherName = (id: string | null) =>
    (teachers ?? []).find((t) => t.id === id)?.fullName ?? null

  // Materias de la carrera seleccionada (todas: libres o con docente)
  const careerSubjects = useMemo(
    () => (subjects ?? []).filter((s) => s.careerId === careerId),
    [subjects, careerId],
  )

  // Materias marcadas (pueden ser de varias carreras: cambia el filtro y sigue sumando)
  const chosenSubjects = useMemo(
    () => (subjects ?? []).filter((s) => selectedSubjects.includes(s.id)),
    [subjects, selectedSubjects],
  )

  const derivedCareers = useMemo(
    () => [...new Set(chosenSubjects.map((s) => careerName(s.careerId)))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chosenSubjects, careers],
  )

  function toggleSubject(id: string) {
    setSelectedSubjects((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function resetForm() {
    setEditing(null)
    setFullName('')
    setEmail('')
    setCareerId('')
    setSelectedSubjects([])
    setError(null)
  }

  function startEdit(teacher: Teacher) {
    const his = (subjects ?? []).filter((s) => s.teacherId === teacher.id)
    setEditing(teacher)
    setFullName(teacher.fullName)
    setEmail(teacher.email ?? '')
    setCareerId(his[0]?.careerId ?? '')
    setSelectedSubjects(his.map((s) => s.id))
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (selectedSubjects.length === 0) {
      setError('Selecciona la carrera y al menos una materia que dicta.')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        await app.updateTeacher({
          id: editing.id,
          fullName: fullName.trim(),
          email: email.trim() || null,
          subjectIds: selectedSubjects,
        })
      } else {
        await app.createTeacher({
          fullName: fullName.trim(),
          email: email.trim() || null,
          subjectIds: selectedSubjects,
        })
      }
      resetForm()
      await Promise.all([reload(), reloadSubjects()])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el docente.')
    } finally {
      setSaving(false)
    }
  }

  const subjectsOf = (teacherId: string) =>
    (subjects ?? []).filter((s) => s.teacherId === teacherId)

  async function handleDelete(teacher: Teacher) {
    if (
      !window.confirm(
        `¿Eliminar al docente «${teacher.fullName}»? Sus asignaturas quedarán sin docente asignado.`,
      )
    )
      return
    setError(null)
    try {
      await app.deleteTeacher(teacher.id)
      if (editing?.id === teacher.id) resetForm()
      await Promise.all([reload(), reloadSubjects()])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar el docente.')
    }
  }

  return (
    <div>
      <PageHeader
        title="Docentes"
        subtitle="Registra los nombres, selecciona la carrera y marca las materias que dicta."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <UserSquare2 className="size-4 text-primary" />
              {editing ? `Editando: ${editing.fullName}` : 'Nuevo docente'}
            </h2>
            {editing && (
              <Button variant="ghost" className="h-7 px-2 text-xs" onClick={resetForm}>
                <X className="size-3.5" />
                Cancelar
              </Button>
            )}
          </div>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <Field label="Nombres completos" required>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ing. Jorge Isaías Caicedo Reyes"
                required
              />
            </Field>
            <Field label="Correo (opcional)">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="docente@espoch.edu.ec"
              />
            </Field>

            <Field label="Carrera" required hint="Al elegirla aparecen sus materias.">
              <Select value={careerId} onChange={(e) => setCareerId(e.target.value)}>
                <option value="">— Seleccionar carrera —</option>
                {(careers ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>

            {careerId && (
              <div>
                <p className="mb-1.5 text-sm font-medium text-ink">
                  Materias de {careerName(careerId)} <span className="text-danger">*</span>
                </p>
                {careerSubjects.length === 0 ? (
                  <p className="rounded-lg bg-canvas px-3 py-2 text-sm text-ink-faint">
                    Esta carrera aún no tiene asignaturas. Créalas primero en «Asignaturas».
                  </p>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-line p-2">
                    {careerSubjects.map((s) => {
                      const otherTeacher =
                        s.teacherId && s.teacherId !== editing?.id ? teacherName(s.teacherId) : null
                      return (
                        <label
                          key={s.id}
                          className={cn(
                            'flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-canvas',
                            selectedSubjects.includes(s.id) && 'bg-primary-soft/60',
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={selectedSubjects.includes(s.id)}
                            onChange={() => toggleSubject(s.id)}
                            className="accent-primary"
                          />
                          <span className="flex-1">{subjectLabel(s)}</span>
                          {otherTeacher && (
                            <span className="text-xs text-warning">dicta {otherTeacher}</span>
                          )}
                        </label>
                      )
                    })}
                  </div>
                )}
                <p className="mt-1 text-xs text-ink-faint">
                  Si marcas una materia que ya dicta otro docente, se le reasignará a este.
                </p>
              </div>
            )}

            {chosenSubjects.length > 0 && (
              <div className="rounded-lg bg-primary-soft px-4 py-2.5 text-sm text-primary">
                <p>
                  Materias: <strong>{chosenSubjects.map((s) => subjectLabel(s)).join(', ')}</strong>
                </p>
                <p className="mt-0.5">
                  Carrera{derivedCareers.length > 1 ? 's' : ''}:{' '}
                  <strong>{derivedCareers.join(', ')}</strong>
                </p>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Registrar docente'}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-3">
          <h2 className="px-6 pt-6 pb-2 text-sm font-semibold text-ink">
            Docentes registrados ({teachers?.length ?? 0})
          </h2>
          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : !teachers || teachers.length === 0 ? (
            <EmptyState message="Aún no hay docentes." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Docente</Th>
                  <Th>Materias que dicta</Th>
                  <Th>Carreras</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {teachers.map((t) => {
                  const ss = subjectsOf(t.id)
                  const cc = [...new Set(ss.map((s) => careerName(s.careerId)))]
                  return (
                    <tr key={t.id} className="hover:bg-canvas/60">
                      <Td>
                        <span className="font-medium">{t.fullName}</span>
                        {t.email && <span className="block text-xs text-ink-faint">{t.email}</span>}
                      </Td>
                      <Td>
                        {ss.length > 0 ? (
                          ss.map((s) => subjectLabel(s)).join(', ')
                        ) : (
                          <Badge tone="warning">Sin materias</Badge>
                        )}
                      </Td>
                      <Td className="text-ink-soft">{cc.length > 0 ? cc.join(', ') : '—'}</Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="outline"
                            className="h-8 px-3 text-xs"
                            onClick={() => startEdit(t)}
                          >
                            <Pencil className="size-3.5" />
                            Editar
                          </Button>
                          <Button
                            variant="danger"
                            className="h-8 px-2.5 text-xs"
                            onClick={() => void handleDelete(t)}
                            title="Eliminar docente"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </Td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  )
}
