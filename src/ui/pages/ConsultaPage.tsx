import { useMemo, useState } from 'react'
import { subjectLabel } from '@/domain/catalog'
import {
  CalendarDays,
  CalendarRange,
  Check,
  Eye,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Microscope,
} from 'lucide-react'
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
  Select,
  Spinner,
  Table,
  Td,
  Th,
} from '../components/primitives'
import { formatTime } from '../lib/format'
import {
  exportAttendanceExcel,
  exportAttendancePdf,
  exportPeriodAttendanceExcel,
  exportPeriodAttendancePdf,
} from '../lib/exportAttendance'
import { cn } from '../lib/cn'
import { CheckoutSourceText, MethodBadge } from '../components/MethodBadge'

const todayISO = () => new Date().toISOString().slice(0, 10)

const formatDateEs = (isoDate: string) => {
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

const dayNameOf = (isoDate: string) =>
  new Date(`${isoDate}T12:00:00`).toLocaleDateString('es-EC', { weekday: 'long' })

type Scope = 'day' | 'period'

export function ConsultaPage() {
  const app = useApp()
  const [scope, setScope] = useState<Scope>('day')
  const [periodId, setPeriodId] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [technician, setTechnician] = useState('Ing. Jairo Jácome T.')

  const { data: periods } = useLiveQuery(() => app.listPeriods(), [])
  const { data: teachers } = useLiveQuery(() => app.listTeachers(), [])
  const { data: subjects } = useLiveQuery(() => app.listSubjects(), [])
  const { data: careers } = useLiveQuery(() => app.listCareers(), [])
  const { data: labs } = useLiveQuery(() => app.listLaboratories(), [])

  const effectivePeriodId = useMemo(() => {
    if (periodId) return periodId
    return periods?.find((p) => p.isActive)?.id ?? ''
  }, [periodId, periods])

  // Filtro en cascada: docente → sus asignaturas
  const filteredSubjects = useMemo(() => {
    if (!subjects) return []
    if (!teacherId) return subjects
    return subjects.filter((s) => s.teacherId === teacherId)
  }, [subjects, teacherId])

  const effectiveSubjectId = useMemo(() => {
    if (subjectId) return subjectId
    if (teacherId && filteredSubjects.length === 1) return filteredSubjects[0].id
    return ''
  }, [subjectId, teacherId, filteredSubjects])

  const selectedSubject = useMemo(
    () => (subjects ?? []).find((s) => s.id === effectiveSubjectId) ?? null,
    [subjects, effectiveSubjectId],
  )
  const autoCareer = useMemo(
    () => (careers ?? []).find((c) => c.id === selectedSubject?.careerId)?.name ?? null,
    [careers, selectedSubject],
  )
  const autoLab = useMemo(
    () => (labs ?? []).find((l) => l.id === selectedSubject?.laboratoryId)?.name ?? null,
    [labs, selectedSubject],
  )

  // Consulta de UN día
  const { data: report, loading: loadingDay } = useLiveQuery(
    async () => {
      if (scope !== 'day' || !effectivePeriodId || !effectiveSubjectId || !date) return null
      return app.getAttendanceReport({
        periodId: effectivePeriodId,
        subjectId: effectiveSubjectId,
        date,
      })
    },
    [scope, effectivePeriodId, effectiveSubjectId, date],
    { live: true },
  )

  // Consulta de TODO el período (clases agrupadas por fecha)
  const { data: periodData, loading: loadingPeriod } = useLiveQuery(
    async () => {
      if (scope !== 'period' || !effectivePeriodId || !effectiveSubjectId) return null
      return app.getPeriodAttendance({ periodId: effectivePeriodId, subjectId: effectiveSubjectId })
    },
    [scope, effectivePeriodId, effectiveSubjectId],
    { live: true },
  )

  const hasDayData = !!report && report.rows.length > 0
  const hasPeriodData = !!periodData && periodData.days.length > 0
  const exportOptions = { technicianName: technician }

  return (
    <div>
      <PageHeader
        title="Consulta y reportes"
        subtitle="Elige período, docente o asignatura: el resto se llena automáticamente."
        actions={
          scope === 'day' ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => report && exportAttendanceExcel(report, exportOptions)}
                disabled={!hasDayData}
              >
                <FileSpreadsheet className="size-4 text-success" />
                Excel
              </Button>
              <Button
                variant="outline"
                onClick={() => report && exportAttendancePdf(report, exportOptions)}
                disabled={!hasDayData}
              >
                <FileText className="size-4 text-danger" />
                PDF
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => periodData && exportPeriodAttendanceExcel(periodData.days, exportOptions)}
                disabled={!hasPeriodData}
              >
                <FileSpreadsheet className="size-4 text-success" />
                Excel · todo el período
              </Button>
              <Button
                variant="outline"
                onClick={() => periodData && exportPeriodAttendancePdf(periodData.days, exportOptions)}
                disabled={!hasPeriodData}
              >
                <FileText className="size-4 text-danger" />
                PDF · todo el período
              </Button>
            </div>
          )
        }
      />

      <Card className="mb-5 p-5">
        {/* Alcance: un día o todo el período */}
        <div className="mb-4 grid max-w-md grid-cols-2 gap-2 rounded-xl bg-canvas p-1.5">
          {(
            [
              { key: 'day', label: 'Una fecha', icon: CalendarDays },
              { key: 'period', label: 'Todo el período', icon: CalendarRange },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setScope(key)}
              className={cn(
                'flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors',
                scope === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
              )}
            >
              <Icon className={cn('size-4', scope === key && 'text-primary')} />
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Período académico">
            <Select value={effectivePeriodId} onChange={(e) => setPeriodId(e.target.value)}>
              {(periods ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.isActive ? ' · activo' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Docente">
            <Select
              value={teacherId}
              onChange={(e) => {
                setTeacherId(e.target.value)
                setSubjectId('')
              }}
            >
              <option value="">Todos</option>
              {(teachers ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Asignatura">
            <Select value={effectiveSubjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">— Seleccionar —</option>
              {filteredSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {subjectLabel(s)}
                </option>
              ))}
            </Select>
          </Field>
          {scope === 'day' ? (
            <Field label="Fecha de asistencia">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          ) : (
            <div className="flex items-end">
              <p className="rounded-lg bg-primary-soft px-3 py-2.5 text-xs text-primary">
                Se incluirán <strong>todas las clases del período</strong>, una hoja por fecha.
              </p>
            </div>
          )}
        </div>

        {selectedSubject && (
          <div className="mt-4 grid grid-cols-1 gap-4 rounded-lg bg-canvas px-4 py-3 sm:grid-cols-3">
            <div className="flex items-center gap-2 text-sm">
              <GraduationCap className="size-4 text-primary" />
              <div>
                <p className="text-xs text-ink-faint">Carrera (automática)</p>
                <p className="font-medium text-ink">{autoCareer ?? '—'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Microscope className="size-4 text-primary" />
              <div>
                <p className="text-xs text-ink-faint">Laboratorio (automático)</p>
                <p className="font-medium text-ink">{autoLab ?? '—'}</p>
              </div>
            </div>
            <Field label="Técnico responsable (firma)">
              <Input value={technician} onChange={(e) => setTechnician(e.target.value)} />
            </Field>
          </div>
        )}
      </Card>

      {/* ---------- Resultado: TODO EL PERÍODO ---------- */}
      {scope === 'period' && (
        <Card>
          {!effectiveSubjectId ? (
            <EmptyState
              icon={<FileBarChart2 className="size-8" />}
              message="Selecciona una asignatura (o un docente) para ver las clases del período."
            />
          ) : loadingPeriod ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : !periodData || periodData.days.length === 0 ? (
            <EmptyState
              icon={<FileBarChart2 className="size-8" />}
              message="No hay clases registradas para esa asignatura en el período."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4 px-6 pt-5 pb-2">
                <h2 className="text-sm font-semibold text-ink">Clases por fecha</h2>
                <Badge tone="primary">{periodData.totalClasses} clases</Badge>
                <Badge tone="neutral">{periodData.totalAttendances} asistencias en total</Badge>
              </div>
              <Table>
                <thead>
                  <tr>
                    <Th>Fecha</Th>
                    <Th>Día</Th>
                    <Th className="text-center">Estudiantes</Th>
                    <Th className="text-right">Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {periodData.days.map((day) => (
                    <tr key={day.attendanceDate} className="hover:bg-canvas/60">
                      <Td className="font-medium">{formatDateEs(day.attendanceDate)}</Td>
                      <Td className="text-ink-soft capitalize">{dayNameOf(day.attendanceDate)}</Td>
                      <Td className="text-center">
                        <Badge tone="primary">{day.rows.length}</Badge>
                      </Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            className="h-8 px-2.5 text-xs"
                            onClick={() => {
                              setDate(day.attendanceDate)
                              setScope('day')
                            }}
                          >
                            <Eye className="size-3.5" />
                            Ver
                          </Button>
                          <Button
                            variant="outline"
                            className="h-8 px-2.5 text-xs"
                            onClick={() => exportAttendancePdf(day, exportOptions)}
                          >
                            <FileText className="size-3.5 text-danger" />
                            PDF
                          </Button>
                          <Button
                            variant="outline"
                            className="h-8 px-2.5 text-xs"
                            onClick={() => exportAttendanceExcel(day, exportOptions)}
                          >
                            <FileSpreadsheet className="size-3.5 text-success" />
                            Excel
                          </Button>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <p className="px-6 py-4 text-xs text-ink-faint">
                «PDF · todo el período» genera un solo documento con una hoja de asistencia por
                cada fecha. El Excel incluye una pestaña «Resumen» más una pestaña por fecha.
              </p>
            </>
          )}
        </Card>
      )}

      {/* ---------- Resultado: UN DÍA ---------- */}
      {scope === 'day' && (
        <Card>
          {!effectiveSubjectId ? (
            <EmptyState
              icon={<FileBarChart2 className="size-8" />}
              message="Selecciona una asignatura (o un docente) para generar el registro de asistencia."
            />
          ) : loadingDay ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : !report || report.rows.length === 0 ? (
            <EmptyState
              icon={<FileBarChart2 className="size-8" />}
              message="No hay asistencias para esa asignatura en la fecha seleccionada."
            />
          ) : (
            <>
              <div className="px-6 pt-5 pb-1 text-center">
                <p className="text-sm font-bold text-ink">
                  Escuela Superior Politécnica de Chimborazo
                </p>
                <p className="text-sm text-ink-soft">Facultad de Mecánica</p>
                <p className="text-sm font-semibold text-ink">
                  Registro de Asistencia de Estudiantes
                </p>
                <p className="mt-1 text-xs text-ink-faint">
                  {report.career} · {report.subject} · {report.teacher} · {report.laboratory} ·{' '}
                  {report.period} · {formatDateEs(report.attendanceDate)}
                </p>
              </div>
              <Table>
                <thead>
                  <tr>
                    <Th className="text-center">No.</Th>
                    <Th>Nombres</Th>
                    <Th>Apellidos</Th>
                    <Th className="text-center">Código</Th>
                    <Th className="text-center">Check</Th>
                    <Th>Ingreso / Salida</Th>
                    <Th>Método</Th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => {
                    const session = report.sessions.find(
                      (s) => s.student.studentCode === r.studentCode,
                    )
                    return (
                      <tr key={r.studentCode} className="hover:bg-canvas/60">
                        <Td className="text-center">{r.no}</Td>
                        <Td>{r.firstName}</Td>
                        <Td>{r.lastName}</Td>
                        <Td className="text-center font-mono text-xs">{r.studentCode}</Td>
                        <Td className="text-center">
                          <Check className="inline size-4 text-success" />
                        </Td>
                        <Td className="text-ink-soft">
                          {session ? (
                            <>
                              {formatTime(session.checkInAt)}
                              {' — '}
                              {session.checkOutAt ? (
                                <>
                                  {formatTime(session.checkOutAt)}{' '}
                                  <CheckoutSourceText source={session.checkoutSource} />
                                </>
                              ) : (
                                <Badge tone="success">En curso</Badge>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                        </Td>
                        <Td>{session ? <MethodBadge method={session.checkinMethod} /> : '—'}</Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
              <p className="px-6 py-4 text-center text-xs text-ink-faint">
                {report.rows.length} estudiante{report.rows.length === 1 ? '' : 's'} · Firma:{' '}
                {technician} — Técnico Responsable del Laboratorio
              </p>
            </>
          )}
        </Card>
      )}
    </div>
  )
}
