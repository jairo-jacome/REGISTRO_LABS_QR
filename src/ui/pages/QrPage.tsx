import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { subjectLabel } from '@/domain/catalog'
import QRCode from 'qrcode'
import { AlertCircle, Maximize2, Minimize2, QrCode, Square, Timer, Users } from 'lucide-react'
import type { QrSession } from '@/domain/qrSession'
import {
  DEFAULT_ROTATION_SECONDS,
  MAX_ROTATION_SECONDS,
  MIN_ROTATION_SECONDS,
} from '@/domain/qrSession'
import { slotInProgress } from '@/domain/schedule'
import type { QrDisplay } from '@/application/use-cases/getQrDisplay'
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
} from '../components/primitives'
import { formatTime } from '../lib/format'
import { cn } from '../lib/cn'

/**
 * Sesiones QR: el técnico/docente abre una sesión para una asignatura con
 * clase en curso y la pantalla del laboratorio muestra el QR rotativo.
 */
export function QrPage() {
  const app = useApp()
  const { data: subjects } = useLiveQuery(() => app.listSubjects(), [])
  const { data: labs } = useLiveQuery(() => app.listLaboratories(), [])
  const {
    data: sessions,
    reload: reloadSessions,
    error: sessionsError,
  } = useLiveQuery(() => app.listActiveQrSessions(), [])

  const [subjectId, setSubjectId] = useState('')
  const [rotation, setRotation] = useState(String(DEFAULT_ROTATION_SECONDS))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const subjectName = (id: string) => subjectLabel(subjects?.find((s) => s.id === id))
  const labName = (id: string) => labs?.find((l) => l.id === id)?.name ?? '—'

  // Solo asignaturas con clase en este momento (15 min de tolerancia)
  const subjectsNow = useMemo(
    () => (subjects ?? []).filter((s) => s.laboratoryId && slotInProgress(s.schedule)),
    [subjects],
  )

  const active = sessions ?? []
  const selected = active.find((s) => s.id === selectedId) ?? active[0] ?? null

  async function handleOpen(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const session = await app.openQrSession({ subjectId, rotationSeconds: Number(rotation) })
      setSelectedId(session.id)
      setSubjectId('')
      await reloadSessions()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir la sesión QR.')
    } finally {
      setBusy(false)
    }
  }

  async function handleClose(session: QrSession) {
    if (!confirm(`¿Cerrar la sesión QR de ${subjectName(session.subjectId)}? El código dejará de funcionar.`)) return
    setError(null)
    try {
      await app.closeQrSession(session.id)
      if (selectedId === session.id) setSelectedId(null)
      await reloadSessions()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cerrar la sesión.')
    }
  }

  if (!subjects || !labs) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Sesiones QR"
        subtitle="Abre una sesión para la clase en curso y proyecta el código: cambia cada pocos segundos y solo vale durante la clase."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <h2 className="mb-4 text-sm font-semibold text-ink">Abrir sesión QR</h2>
            <form onSubmit={(e) => void handleOpen(e)} className="space-y-4">
              <Field label="Asignatura con clase ahora" required>
                <Select
                  name="subject"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  required
                >
                  <option value="">
                    {subjectsNow.length === 0 ? 'Ninguna asignatura tiene clase ahora' : '— Seleccionar —'}
                  </option>
                  {subjectsNow.map((s) => (
                    <option key={s.id} value={s.id}>
                      {subjectLabel(s)} · {labName(s.laboratoryId ?? '')}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Rotación del código (segundos)"
                required
                hint={`Entre ${MIN_ROTATION_SECONDS} y ${MAX_ROTATION_SECONDS}. Menos segundos = menos tiempo para reenviar una foto del QR.`}
              >
                <Input
                  name="rotation"
                  type="number"
                  min={MIN_ROTATION_SECONDS}
                  max={MAX_ROTATION_SECONDS}
                  step={1}
                  value={rotation}
                  onChange={(e) => setRotation(e.target.value)}
                  required
                />
              </Field>
              {error && (
                <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  {error}
                </div>
              )}
              <Button type="submit" className="w-full" disabled={busy || !subjectId}>
                <QrCode className="size-4" />
                {busy ? 'Abriendo…' : 'Abrir sesión QR'}
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="px-6 pt-6 pb-2 text-sm font-semibold text-ink">
              Sesiones abiertas ({active.length})
            </h2>
            {sessionsError && <p className="px-6 pb-4 text-sm text-danger">{sessionsError}</p>}
            {active.length === 0 ? (
              <EmptyState icon={<QrCode className="size-8" />} message="No hay sesiones QR abiertas." />
            ) : (
              <ul className="divide-y divide-line/70 pb-2">
                {active.map((s) => (
                  <li
                    key={s.id}
                    className={cn(
                      'flex items-center justify-between gap-3 px-6 py-3',
                      selected?.id === s.id && 'bg-primary-soft/50',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(s.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <p className="truncate text-sm font-semibold text-ink">{subjectName(s.subjectId)}</p>
                      <p className="text-xs text-ink-soft">
                        {labName(s.laboratoryId)} · cada {s.rotationSeconds} s · hasta {formatTime(s.closesAt)}
                      </p>
                    </button>
                    <Button
                      variant="danger"
                      className="h-8 px-3 text-xs"
                      onClick={() => void handleClose(s)}
                    >
                      <Square className="size-3.5" />
                      Cerrar
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="lg:col-span-3">
          {selected ? (
            <QrDisplayCard
              key={selected.id}
              session={selected}
              subjectName={subjectName(selected.subjectId)}
              enrolled={subjects.find((x) => x.id === selected.subjectId)?.enrolled ?? null}
              labName={labName(selected.laboratoryId)}
              onEnded={() => void reloadSessions()}
            />
          ) : (
            <Card className="flex h-full min-h-80 items-center justify-center p-8">
              <EmptyState
                icon={<QrCode className="size-10" />}
                message="Abre una sesión para mostrar el código QR en la pantalla del laboratorio."
              />
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

/** QR grande con cuenta regresiva y contador de registrados. */
function QrDisplayCard({
  session,
  subjectName,
  labName,
  enrolled,
  onEnded,
}: {
  session: QrSession
  subjectName: string
  /** Matriculados en la asignatura (null si no se conoce). */
  enrolled: number | null
  labName: string
  onEnded: () => void
}) {
  const app = useApp()
  const [view, setView] = useState<{ display: QrDisplay; svg: string; offset: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const rotateTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const refreshRef = useRef<() => void>(() => {})
  const onEndedRef = useRef(onEnded)
  useEffect(() => {
    onEndedRef.current = onEnded
  })

  const refresh = useCallback(async () => {
    try {
      const d = await app.getQrDisplay(session.id, window.location.origin)
      // desfase entre el reloj del servidor y el del navegador
      const offset = new Date(d.serverNow).getTime() - Date.now()
      const svg = d.url
        ? await QRCode.toString(d.url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
        : ''
      setView({ display: d, svg, offset })
      setError(null)
      if (d.closed) onEndedRef.current()
      // pedir el token nuevo justo cuando rote el paso
      clearTimeout(rotateTimer.current)
      if (d.validUntil) {
        const wait = new Date(d.validUntil).getTime() - (Date.now() + offset)
        rotateTimer.current = setTimeout(() => refreshRef.current(), Math.max(50, wait + 50))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo obtener el código.')
    }
  }, [app, session.id])

  useEffect(() => {
    refreshRef.current = () => void refresh()
  }, [refresh])

  // Primera carga y refresco periódico (contador de registrados)
  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0)
    const id = setInterval(() => void refresh(), 3000)
    return () => {
      clearTimeout(first)
      clearInterval(id)
      clearTimeout(rotateTimer.current)
    }
  }, [refresh])

  // Reloj local para la cuenta regresiva
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  const display = view?.display ?? null
  const svg = view?.svg ?? ''
  const validUntil = display?.validUntil ? new Date(display.validUntil).getTime() : null
  const secondsLeft =
    validUntil === null ? 0 : Math.max(0, Math.ceil((validUntil - (now + (view?.offset ?? 0))) / 1000))

  const rotation = display?.rotationSeconds ?? session.rotationSeconds
  const progress = rotation ? Math.min(100, (secondsLeft / rotation) * 100) : 0

  return (
    <Card
      className={cn(
        'flex flex-col items-center p-6 sm:p-8',
        fullscreen && 'fixed inset-0 z-50 justify-center rounded-none border-0',
      )}
    >
      <div className="mb-4 flex w-full items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">Escanea para registrar tu ingreso</p>
          <h2 className="truncate text-xl font-bold text-ink">{subjectName}</h2>
          <p className="text-sm text-ink-soft">{labName}</p>
        </div>
        <Button
          variant="outline"
          className="h-9 shrink-0 px-3"
          onClick={() => setFullscreen((f) => !f)}
          aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
        >
          {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </Button>
      </div>

      {error && <p className="mb-3 text-sm text-danger">{error}</p>}

      {display?.closed ? (
        <EmptyState icon={<QrCode className="size-10" />} message="La sesión terminó: el código ya no es válido." />
      ) : (
        <div
          data-testid="qr-display"
          data-token={display?.token ?? ''}
          data-session-id={session.id}
          className={cn(
            'aspect-square w-full rounded-xl border border-line bg-white p-3',
            fullscreen ? 'max-w-[min(80vh,80vw)]' : 'max-w-md',
          )}
        >
          {svg ? (
            <div
              className="size-full [&>svg]:size-full"
              role="img"
              aria-label="Código QR de registro"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ) : (
            <div className="flex size-full items-center justify-center">
              <Spinner />
            </div>
          )}
        </div>
      )}

      {!display?.closed && (
        <div className="mt-5 w-full max-w-md">
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 text-ink-soft">
              <Timer className="size-4" />
              Nuevo código en{' '}
              <strong className="text-ink" data-testid="qr-countdown">
                {secondsLeft}
              </strong>{' '}
              s
            </span>
            <Badge tone="neutral">cada {rotation} s</Badge>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-canvas">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center gap-2 rounded-xl bg-success-soft px-5 py-3 text-success">
        <Users className="size-5" />
        <span className="text-2xl font-bold" data-testid="qr-registered">
          {display?.registeredCount ?? 0}
        </span>
        {enrolled !== null ? (
          <>
            <span className="text-2xl font-bold" data-testid="qr-enrolled">
              / {enrolled}
            </span>
            <span className="text-sm font-medium">registrados / matriculados</span>
          </>
        ) : (
          <span className="text-sm font-medium">registrados en esta sesión</span>
        )}
      </div>
      <p className="mt-3 text-xs text-ink-faint">
        Válido hasta el fin de la clase ({formatTime(session.closesAt)}). Abre {window.location.host}/r con la
        cámara del teléfono.
      </p>
    </Card>
  )
}
