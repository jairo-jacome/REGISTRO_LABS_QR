import { useState, type FormEvent } from 'react'
import { AlertCircle, BookOpen, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useApp } from '../app/AppContext'
import { subjectLabel, type Subject } from '@/domain/catalog'
import {
  DAY_NAMES,
  SCHEDULE_HOURS,
  SCHEDULE_WINDOW_TEXT,
  formatSchedule,
  isValidSlot,
  type ScheduleSlot,
} from '@/domain/schedule'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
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

export function AsignaturasPage() {
  const app = useApp()
  const { data: subjects, loading, reload } = useLiveQuery(() => app.listSubjects(), [], { live: true })
  const { data: careers } = useLiveQuery(() => app.listCareers(), [])
  const { data: labs } = useLiveQuery(() => app.listLaboratories(), [])
  const { data: teachers } = useLiveQuery(() => app.listTeachers(), [])

  const [editing, setEditing] = useState<Subject | null>(null)
  const [name, setName] = useState('')
  const [careerId, setCareerId] = useState('')
  const [laboratoryId, setLaboratoryId] = useState('')
  const [level, setLevel] = useState('')
  const [parallel, setParallel] = useState('')
  const [enrolled, setEnrolled] = useState('')
  const [slots, setSlots] = useState<ScheduleSlot[]>([])
  const [newSlot, setNewSlot] = useState<ScheduleSlot>({ day: 1, startTime: '07:00', endTime: '09:00' })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const careerName = (id: string | null) => (careers ?? []).find((c) => c.id === id)?.name ?? '—'
  const labName = (id: string | null) => (labs ?? []).find((l) => l.id === id)?.name ?? '—'
  const labCode = (id: string | null) => (labs ?? []).find((l) => l.id === id)?.code ?? '—'
  const teacherName = (id: string | null) =>
    (teachers ?? []).find((t) => t.id === id)?.fullName ?? 'Sin asignar'

  function resetForm() {
    setEditing(null)
    setName('')
    setCareerId('')
    setLaboratoryId('')
    setLevel('')
    setParallel('')
    setEnrolled('')
    setSlots([])
    setNewSlot({ day: 1, startTime: '07:00', endTime: '09:00' })
    setError(null)
  }

  function startEdit(subject: Subject) {
    setEditing(subject)
    setName(subject.name)
    setCareerId(subject.careerId ?? '')
    setLaboratoryId(subject.laboratoryId ?? '')
    setLevel(subject.level?.toString() ?? '')
    setParallel(subject.parallel ?? '')
    setEnrolled(subject.enrolled?.toString() ?? '')
    setSlots(subject.schedule)
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function addSlot() {
    setError(null)
    if (!isValidSlot(newSlot)) {
      setError(`Horario inválido: lunes a viernes, entre ${SCHEDULE_WINDOW_TEXT.replace('–', ' y ')}, inicio antes del fin.`)
      return
    }
    setSlots([...slots, newSlot])
  }

  async function handleDelete(id: string, subjectName: string) {
    if (!window.confirm(`¿Eliminar la asignatura «${subjectName}»? Esta acción no se puede deshacer.`))
      return
    setError(null)
    try {
      await app.deleteSubject(id)
      if (editing?.id === id) resetForm()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar la asignatura.')
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    // Si no se presionó «+», se toma la franja que está en los selectores
    let schedule = slots
    if (schedule.length === 0) {
      if (!isValidSlot(newSlot)) {
        setError(`Horario inválido: lunes a viernes, entre ${SCHEDULE_WINDOW_TEXT.replace('–', ' y ')}, inicio antes del fin.`)
        return
      }
      schedule = [newSlot]
    }
    // PAO, paralelo y matriculados son opcionales (vacío = no se conoce)
    const levelValue = level.trim() === '' ? null : Number(level)
    const enrolledValue = enrolled.trim() === '' ? null : Number(enrolled)
    if (levelValue !== null && (!Number.isInteger(levelValue) || levelValue < 1)) {
      setError('El PAO debe ser un número entero mayor o igual a 1.')
      return
    }
    if (enrolledValue !== null && (!Number.isInteger(enrolledValue) || enrolledValue < 0)) {
      setError('Los matriculados deben ser un número entero mayor o igual a 0.')
      return
    }
    const extra = { level: levelValue, parallel: parallel.trim() || null, enrolled: enrolledValue }
    setSaving(true)
    try {
      if (editing) {
        await app.updateSubject({ id: editing.id, name: name.trim(), careerId, laboratoryId, schedule, ...extra })
      } else {
        await app.createSubject({ name: name.trim(), careerId, laboratoryId, schedule, ...extra })
      }
      resetForm()
      await reload()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Error al ${editing ? 'guardar' : 'crear'} la asignatura.`,
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Asignaturas"
        subtitle={`Cada asignatura se asigna a una carrera, un laboratorio y un horario (lunes a viernes, ${SCHEDULE_WINDOW_TEXT}). PAO, paralelo y matriculados son opcionales.`}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <BookOpen className="size-4 text-primary" />
              {editing ? `Editando: ${subjectLabel(editing)}` : 'Nueva asignatura'}
            </h2>
            {editing && (
              <Button variant="ghost" className="h-7 px-2 text-xs" onClick={resetForm}>
                <X className="size-3.5" />
                Cancelar
              </Button>
            )}
          </div>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <Field label="Nombre" required>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Mecánica de Sólidos"
                required
              />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="PAO">
                <Input name="level" type="number" min={1} step={1} value={level} onChange={(e) => setLevel(e.target.value)} placeholder="—" />
              </Field>
              <Field label="Paralelo">
                <Input name="parallel" value={parallel} onChange={(e) => setParallel(e.target.value)} placeholder="Ej. 1" maxLength={10} />
              </Field>
              <Field label="Matriculados">
                <Input name="enrolled" type="number" min={0} step={1} value={enrolled} onChange={(e) => setEnrolled(e.target.value)} placeholder="—" />
              </Field>
            </div>
            <Field label="Carrera" required>
              <Select value={careerId} onChange={(e) => setCareerId(e.target.value)} required>
                <option value="">— Seleccionar —</option>
                {(careers ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Laboratorio" required>
              <Select value={laboratoryId} onChange={(e) => setLaboratoryId(e.target.value)} required>
                <option value="">— Seleccionar —</option>
                {(labs ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>

            <div>
              <p className="mb-1.5 text-sm font-medium text-ink">
                Horario <span className="text-danger">*</span>
              </p>
              <div className="flex items-end gap-2">
                <Select
                  className="flex-1"
                  value={newSlot.day}
                  onChange={(e) => setNewSlot({ ...newSlot, day: Number(e.target.value) })}
                >
                  {Object.entries(DAY_NAMES).map(([d, label]) => (
                    <option key={d} value={d}>
                      {label}
                    </option>
                  ))}
                </Select>
                <Select
                  className="w-24"
                  value={newSlot.startTime}
                  onChange={(e) => setNewSlot({ ...newSlot, startTime: e.target.value })}
                >
                  {SCHEDULE_HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </Select>
                <Select
                  className="w-24"
                  value={newSlot.endTime}
                  onChange={(e) => setNewSlot({ ...newSlot, endTime: e.target.value })}
                >
                  {SCHEDULE_HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 px-3"
                  onClick={addSlot}
                  title="Agregar otra franja de horario"
                >
                  <Plus className="size-4" />
                </Button>
              </div>
              <p className="mt-1 text-xs text-ink-faint">
                La franja seleccionada se incluye automáticamente. Usa «+» solo para añadir más
                días u horas.
              </p>
              {slots.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {slots.map((s, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg bg-canvas px-3 py-1.5 text-sm"
                    >
                      <span>
                        {DAY_NAMES[s.day]} · {s.startTime}–{s.endTime}
                      </span>
                      <button
                        type="button"
                        className="cursor-pointer text-ink-faint hover:text-danger"
                        onClick={() => setSlots(slots.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear asignatura'}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-3">
          <h2 className="px-6 pt-6 pb-2 text-sm font-semibold text-ink">
            Asignaturas registradas ({subjects?.length ?? 0})
          </h2>
          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : !subjects || subjects.length === 0 ? (
            <EmptyState message="Aún no hay asignaturas." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Asignatura</Th>
                  <Th>PAO · Par.</Th>
                  <Th className="text-right">Matric.</Th>
                  <Th>Carrera</Th>
                  <Th>Laboratorio</Th>
                  <Th>Docente</Th>
                  <Th>Horario</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {subjects.map((s) => (
                  <tr key={s.id} className="hover:bg-canvas/60">
                    <Td className="font-medium">{s.name}</Td>
                    <Td className="whitespace-nowrap">
                      {s.level ?? <span className="text-ink-faint">—</span>} ·{' '}
                      {s.parallel ? `P${s.parallel}` : <span className="text-ink-faint">—</span>}
                    </Td>
                    <Td className="text-right">{s.enrolled ?? <span className="text-ink-faint">—</span>}</Td>
                    <Td>{careerName(s.careerId)}</Td>
                    <Td className="font-mono text-xs whitespace-nowrap">
                      <abbr title={labName(s.laboratoryId)} className="no-underline">
                        {labCode(s.laboratoryId)}
                      </abbr>
                    </Td>
                    <Td className={s.teacherId ? '' : 'text-ink-faint'}>{teacherName(s.teacherId)}</Td>
                    <Td className="min-w-56 text-xs text-ink-soft">{formatSchedule(s.schedule)}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="outline"
                          className="h-8 px-3 text-xs"
                          onClick={() => startEdit(s)}
                        >
                          <Pencil className="size-3.5" />
                          Editar
                        </Button>
                        <Button
                          variant="danger"
                          className="h-8 px-2.5 text-xs"
                          onClick={() => void handleDelete(s.id, subjectLabel(s))}
                          title="Eliminar asignatura"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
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
