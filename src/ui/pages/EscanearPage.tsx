import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Clock, Microscope, QrCode, ScanLine, UserPlus } from 'lucide-react'
import { needsRegistration, type ScanOutcome } from '@/domain/scanAttempt'
import { useApp } from '../app/AppContext'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { Button, Card, Field, Input, Select } from '../components/primitives'
import { formatTime } from '../lib/format'

const DRAFT_KEY = 'rl_scan_draft'

interface Draft {
  studentCode: string
  firstName: string
  lastName: string
  careerId: string
}

const emptyDraft: Draft = { studentCode: '', firstName: '', lastName: '', careerId: '' }

/** El borrador del formulario se recuerda en este teléfono (si hay que volver a escanear). */
function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    return raw ? { ...emptyDraft, ...(JSON.parse(raw) as Partial<Draft>) } : emptyDraft
  } catch {
    return emptyDraft
  }
}

function saveDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    else localStorage.removeItem(DRAFT_KEY)
  } catch {
    // almacenamiento no disponible (modo privado): el formulario funciona igual
  }
}

/**
 * Página pública /r?t=<token>: el estudiante llega aquí al escanear el QR
 * del laboratorio con su teléfono. El servidor valida el token y registra
 * el ingreso; esta página solo recoge el código (y los datos la primera vez).
 */
export function EscanearPage() {
  const app = useApp()
  const [params] = useSearchParams()
  const token = params.get('t') ?? ''

  const [draft, setDraft] = useState<Draft>(loadDraft)
  const [askRegistration, setAskRegistration] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)

  const { data: careers } = useLiveQuery(
    () => (askRegistration ? app.listCareers() : Promise.resolve([])),
    [askRegistration],
  )

  useEffect(() => {
    saveDraft(draft)
  }, [draft])

  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await app.scanCheckIn({
        token,
        studentCode: draft.studentCode,
        ...(askRegistration
          ? { firstName: draft.firstName, lastName: draft.lastName, careerId: draft.careerId || null }
          : {}),
      })
      if (needsRegistration(result)) {
        setAskRegistration(true)
        setError(result.message)
        return
      }
      if (result.ok) saveDraft(null)
      setOutcome(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el ingreso. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  // ---------- Sin token: llegó sin escanear ----------
  if (!token) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <QrCode className="mx-auto mb-4 size-12 text-primary" />
        <h1 className="text-xl font-bold text-ink">Escanea el código QR del laboratorio</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Esta página se abre al escanear con la cámara del teléfono el código que se proyecta en el
          laboratorio. El código cambia cada pocos segundos, así que escanéalo en el momento.
        </p>
        <Link to="/" className="mt-5 inline-block text-sm font-medium text-primary hover:underline">
          ¿Cómo funciona?
        </Link>
      </Card>
    )
  }

  // ---------- Resultado ----------
  if (outcome) {
    const ok = outcome.ok
    return (
      <Card className="mx-auto max-w-md p-8 text-center" >
        <div data-testid="scan-result" data-result={outcome.result} data-reason={outcome.reason ?? ''}>
          {ok ? (
            <CheckCircle2 className="mx-auto mb-4 size-16 text-success" />
          ) : (
            <AlertCircle className="mx-auto mb-4 size-16 text-danger" />
          )}
          <h1 className={`text-xl font-bold ${ok ? 'text-ink' : 'text-danger'}`}>{outcome.message}</h1>
          {ok && outcome.checkIn && (
            <div className="mt-4 space-y-2 rounded-lg bg-canvas px-4 py-3 text-left text-sm">
              <p className="font-semibold text-ink">
                {outcome.checkIn.studentName}{' '}
                <span className="font-normal text-ink-soft">({outcome.checkIn.studentCode})</span>
              </p>
              <p className="flex items-center gap-2 text-ink-soft">
                <Microscope className="size-4 text-primary" />
                {outcome.checkIn.laboratoryName}
              </p>
              <p className="flex items-center gap-2 text-ink-soft">
                <ScanLine className="size-4 text-primary" />
                {outcome.checkIn.subjectLabel}
              </p>
              <p className="flex items-center gap-2 text-ink-soft">
                <Clock className="size-4 text-primary" />
                Ingreso a las {formatTime(outcome.checkIn.checkInAt)}
              </p>
            </div>
          )}
          {!ok && (
            <p className="mt-3 text-sm text-ink-soft">
              {outcome.result === 'expired' || outcome.result === 'invalid'
                ? 'Apunta la cámara al código que está en la pantalla ahora mismo.'
                : 'Si crees que es un error, acércate al técnico del laboratorio.'}
            </p>
          )}
        </div>
      </Card>
    )
  }

  // ---------- Formulario ----------
  return (
    <Card className="mx-auto max-w-md p-6 sm:p-8">
      <div className="mb-5 text-center">
        <ScanLine className="mx-auto mb-3 size-10 text-primary" />
        <h1 className="text-xl font-bold text-ink">Registrar mi ingreso</h1>
        <p className="mt-1 text-sm text-ink-soft">Escribe tu código de estudiante para confirmar.</p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" data-testid="scan-form">
        <Field label="Código de estudiante" required hint="Solo números, de 4 a 6 dígitos.">
          <Input
            name="studentCode"
            value={draft.studentCode}
            onChange={(e) => update({ studentCode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            placeholder="Ej. 8677"
            inputMode="numeric"
            autoComplete="off"
            required
            autoFocus
          />
        </Field>

        {askRegistration && (
          <div className="space-y-4 rounded-lg border border-primary/30 bg-primary-soft/40 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-primary">
              <UserPlus className="size-4" />
              Primer registro: completa tus datos
            </p>
            <Field label="Nombres" required>
              <Input name="firstName" value={draft.firstName} onChange={(e) => update({ firstName: e.target.value })} required />
            </Field>
            <Field label="Apellidos" required>
              <Input name="lastName" value={draft.lastName} onChange={(e) => update({ lastName: e.target.value })} required />
            </Field>
            <Field label="Carrera" required>
              <Select name="careerId" value={draft.careerId} onChange={(e) => update({ careerId: e.target.value })} required>
                <option value="">— Seleccionar —</option>
                {(careers ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}

        {error && (
          <div
            className={`flex items-start gap-2 rounded-lg px-4 py-3 text-sm ${
              askRegistration ? 'bg-primary-soft text-primary' : 'bg-danger-soft text-danger'
            }`}
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}

        <Button type="submit" className="h-12 w-full text-base" disabled={busy || draft.studentCode.length < 4}>
          {busy ? 'Registrando…' : 'Registrar ingreso'}
        </Button>
        <p className="text-center text-xs text-ink-faint">
          El código QR caduca en segundos: si tardas demasiado, vuelve a escanearlo (tus datos se conservan).
        </p>
      </form>
    </Card>
  )
}
