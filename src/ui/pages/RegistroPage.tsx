import { useMemo, useState, type FormEvent } from 'react'
import { subjectLabel } from '@/domain/catalog'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  GraduationCap,
  Microscope,
  PlusSquare,
  UserPlus,
  UserRound,
  Zap,
} from 'lucide-react'
import { useApp } from '../app/AppContext'
import type { CheckInResult } from '@/application/use-cases/quickCheckIn'
import type { StudentLookup } from '@/application/use-cases/lookupStudent'
import type { Subject } from '@/domain/catalog'
import { formatSchedule, slotInProgress } from '@/domain/schedule'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { Button, Card, Field, Input, PageHeader, Select, Spinner } from '../components/primitives'
import { formatTime } from '../lib/format'
import { cn } from '../lib/cn'

type Mode = 'quick' | 'first' | 'additional'

const modes = [
  { key: 'quick', label: 'Registro rápido', icon: Zap, desc: 'Solo código — autocompleta datos' },
  { key: 'first', label: 'Primera vez', icon: UserPlus, desc: 'Estudiantes nuevos — formulario completo' },
  { key: 'additional', label: 'Registrar otro laboratorio', icon: PlusSquare, desc: 'Código + nueva asignatura' },
] as const

export function RegistroPage() {
  const app = useApp()
  const [mode, setMode] = useState<Mode>('quick')
  const [studentCode, setStudentCode] = useState('')
  const [lookup, setLookup] = useState<StudentLookup | null>(null)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [careerId, setCareerId] = useState('')
  const [subjectId, setSubjectId] = useState('')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<CheckInResult | null>(null)

  const { data: labs } = useLiveQuery(() => app.listLaboratories(), [])
  const { data: careers } = useLiveQuery(() => app.listCareers(), [])
  const { data: subjects } = useLiveQuery(() => app.listSubjects(), [])
  const { data: teachers } = useLiveQuery(() => app.listTeachers(), [])

  const labName = (id: string | null) => (labs ?? []).find((l) => l.id === id)?.name ?? 'Sin laboratorio'
  const teacherName = (id: string | null) =>
    (teachers ?? []).find((t) => t.id === id)?.fullName ?? 'Sin docente'
  const careerNameOf = (id: string | null) => (careers ?? []).find((c) => c.id === id)?.name ?? null

  /** Asignaturas a mostrar según el flujo: SIEMPRE filtrado a lo que corresponde. */
  const subjectOptions: Subject[] = useMemo(() => {
    const all = subjects ?? []
    if (mode === 'quick') {
      // Solo las asignaturas donde el estudiante ya se ha registrado
      return all.filter((s) => lookup?.enrolledSubjectIds.includes(s.id))
    }
    if (mode === 'additional') {
      // Solo asignaturas NUEVAS para él
      return all.filter((s) => !lookup?.enrolledSubjectIds.includes(s.id))
    }
    // Primera vez: filtradas por la carrera elegida
    return careerId ? all.filter((s) => s.careerId === careerId) : []
  }, [subjects, mode, lookup, careerId])

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setLookup(null)
    setSubjectId('')
  }

  function resetAll() {
    setStudentCode('')
    setLookup(null)
    setFirstName('')
    setLastName('')
    setCareerId('')
    setSubjectId('')
    setResult(null)
    setError(null)
  }

  async function handleLookup(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const found = await app.lookupStudent(studentCode)
      setLookup(found)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al buscar el estudiante.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      let res: CheckInResult
      if (mode === 'quick') {
        res = await app.quickCheckIn({ studentCode, subjectId, checkinMethod: 'assisted' })
      } else if (mode === 'additional') {
        res = await app.registerAdditionalLab({ studentCode, subjectId, checkinMethod: 'assisted' })
      } else {
        res = await app.registerFirstTime({
          studentCode,
          firstName,
          lastName,
          careerId: careerId || null,
          subjectId,
          checkinMethod: 'assisted',
        })
      }
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado al registrar.')
    } finally {
      setBusy(false)
    }
  }

  if (!labs || !careers || !subjects || !teachers) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  // ---------- Pantalla de éxito ----------
  if (result) {
    const lab = labs.find((l) => l.id === result.record.laboratoryId)
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <CheckCircle2 className="mx-auto mb-4 size-14 text-success" />
        <h2 className="text-xl font-bold text-ink">¡Ingreso registrado!</h2>
        <p className="mt-2 text-ink-soft">
          <strong>
            {result.student.firstName} {result.student.lastName}
          </strong>{' '}
          ({result.student.studentCode}) ingresó a <strong>{lab?.name ?? 'el laboratorio'}</strong>{' '}
          a las <strong>{formatTime(result.record.checkInAt)}</strong>.
        </p>
        <Button className="mt-6" onClick={resetAll}>
          Nuevo registro
        </Button>
      </Card>
    )
  }

  const needsLookup = mode === 'quick' || mode === 'additional'

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Registro asistido"
        subtitle="Para estudiantes sin teléfono: el técnico registra el ingreso con el código del estudiante. Queda marcado como «Asistido»."
      />

      <div className="mb-5 grid grid-cols-1 gap-2 rounded-xl bg-canvas p-1.5 sm:grid-cols-3">
        {modes.map(({ key, label, icon: Icon, desc }) => (
          <button
            key={key}
            type="button"
            onClick={() => switchMode(key)}
            className={cn(
              'flex cursor-pointer flex-col items-center gap-0.5 rounded-lg px-3 py-3 transition-colors',
              mode === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
            )}
          >
            <span className="flex items-center gap-2 text-center text-sm font-semibold">
              <Icon className={cn('size-4 shrink-0', mode === key && 'text-primary')} />
              {label}
            </span>
            <span className="text-xs text-ink-faint">{desc}</span>
          </button>
        ))}
      </div>

      {/* ---------- PASO 1 (rápido / otro laboratorio): solo el código ---------- */}
      {needsLookup && !lookup && (
        <Card className="p-6">
          <form onSubmit={(e) => void handleLookup(e)} className="space-y-4">
            <Field label="Código de estudiante" required hint="Solo números, de 4 a 6 dígitos.">
              <Input
                value={studentCode}
                onChange={(e) => setStudentCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Ej. 8677"
                inputMode="numeric"
                required
                autoFocus
              />
            </Field>
            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Buscando…' : 'Continuar'}
            </Button>
          </form>
        </Card>
      )}

      {/* ---------- PASO 2: bienvenida + selección de asignatura ---------- */}
      {needsLookup && lookup && (
        <Card className="p-6">
          <div className="mb-5 flex items-center gap-3 rounded-lg bg-success-soft px-4 py-3">
            <UserRound className="size-8 rounded-full bg-success/15 p-1.5 text-success" />
            <div>
              <p className="font-semibold text-ink">
                ¡Bienvenido, {lookup.student.firstName} {lookup.student.lastName}!
              </p>
              <p className="text-xs text-ink-soft">
                Código {lookup.student.studentCode}
                {careerNameOf(lookup.student.careerId)
                  ? ` · ${careerNameOf(lookup.student.careerId)}`
                  : ''}
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
            <p className="text-sm font-medium text-ink">
              {mode === 'quick'
                ? 'Escoge la asignatura en la que vas a registrarte (tus asignaturas):'
                : 'Escoge la NUEVA asignatura para el laboratorio adicional:'}
            </p>

            <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-ink-soft">
              Solo puedes registrarte en asignaturas que tengan clase en este momento (se permite
              llegar hasta 15 minutos antes).
            </p>

            {subjectOptions.length === 0 ? (
              <p className="rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning">
                {mode === 'quick'
                  ? 'Aún no tienes asignaturas registradas. Usa «Registrar otro laboratorio» para inscribirte en una.'
                  : 'Ya estás registrado en todas las asignaturas disponibles.'}
              </p>
            ) : (
              <div className="space-y-2">
                {subjectOptions.map((s) => {
                  const enClase = !!slotInProgress(s.schedule)
                  return (
                    <label
                      key={s.id}
                      className={cn(
                        'flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors',
                        !enClase
                          ? 'cursor-not-allowed border-line opacity-55'
                          : subjectId === s.id
                            ? 'cursor-pointer border-primary bg-primary-soft/60'
                            : 'cursor-pointer border-line hover:border-primary/40',
                      )}
                    >
                      <input
                        type="radio"
                        name="subject"
                        checked={subjectId === s.id}
                        onChange={() => setSubjectId(s.id)}
                        disabled={!enClase}
                        className="mt-1 accent-primary"
                      />
                      <span className="flex-1">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                          {subjectLabel(s)}
                          {!enClase && (
                            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-bold text-warning">
                              Fuera de horario
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-soft">
                          <span className="flex items-center gap-1">
                            <Microscope className="size-3" />
                            {labName(s.laboratoryId)}
                          </span>
                          <span className="flex items-center gap-1">
                            <GraduationCap className="size-3" />
                            {teacherName(s.teacherId)}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="size-3" />
                            {formatSchedule(s.schedule)}
                          </span>
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setLookup(null)}>
                <ArrowLeft className="size-4" />
                Atrás
              </Button>
              <Button type="submit" className="flex-1" disabled={busy || !subjectId}>
                {busy
                  ? 'Registrando…'
                  : mode === 'quick'
                    ? 'Registrar Acceso Rápido'
                    : 'Registrar laboratorio adicional'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* ---------- Primera vez: formulario completo ---------- */}
      {mode === 'first' && (
        <Card className="p-6">
          <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
            <Field label="Código de estudiante" required hint="Solo números, de 4 a 6 dígitos.">
              <Input
                value={studentCode}
                onChange={(e) => setStudentCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Ej. 8677"
                inputMode="numeric"
                required
                autoFocus
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nombres" required>
                <Input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="César Alexander"
                  required
                />
              </Field>
              <Field label="Apellidos" required>
                <Input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Andrade Pazmiño"
                  required
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Carrera" required>
                <Select
                  value={careerId}
                  onChange={(e) => {
                    setCareerId(e.target.value)
                    setSubjectId('')
                  }}
                  required
                >
                  <option value="">— Seleccionar —</option>
                  {careers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Asignatura" required>
                <Select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  required
                  disabled={!careerId}
                >
                  <option value="">{careerId ? '— Seleccionar —' : 'Elige primero la carrera'}</option>
                  {subjectOptions.map((s) => {
                    const enClase = !!slotInProgress(s.schedule)
                    return (
                      <option key={s.id} value={s.id} disabled={!enClase}>
                        {subjectLabel(s)}
                        {enClase ? '' : ' — fuera de horario'}
                      </option>
                    )
                  })}
                </Select>
              </Field>
            </div>

            {subjectId && (
              <div className="grid grid-cols-1 gap-4 rounded-lg bg-canvas px-4 py-3 sm:grid-cols-2">
                <div className="flex items-center gap-2 text-sm">
                  <Microscope className="size-4 text-primary" />
                  <div>
                    <p className="text-xs text-ink-faint">Laboratorio asignado</p>
                    <p className="font-medium text-ink">
                      {labName(subjects.find((s) => s.id === subjectId)?.laboratoryId ?? null)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <GraduationCap className="size-4 text-primary" />
                  <div>
                    <p className="text-xs text-ink-faint">Docente</p>
                    <p className="font-medium text-ink">
                      {teacherName(subjects.find((s) => s.id === subjectId)?.teacherId ?? null)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Registrando…' : 'Registrar Ingreso'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}
