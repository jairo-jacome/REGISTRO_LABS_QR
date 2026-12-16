import { useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2, ClipboardList, Info, Lock } from 'lucide-react'
import {
  CSUQ_CLOSED_MESSAGE,
  CSUQ_COMMENT_MAX,
  CSUQ_ITEMS,
  CSUQ_SCALE_LABELS,
  CSUQ_SCALE_VALUES,
  CSUQ_SUBSCALE_LABELS,
  type CsuqAnswer,
  type CsuqSubmitStatus,
} from '@/domain/csuq'
import { useApp } from '../app/AppContext'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { Button, Card, Field, Input, Select, Spinner } from '../components/primitives'
import { cn } from '../lib/cn'

const CONSENT_TEXT =
  'Este cuestionario evalúa su experiencia con el sistema de registro de asistencia con código QR de los laboratorios de cómputo de la Facultad de Mecánica de la ESPOCH. Forma parte de una investigación de la Maestría en Ingeniería en Software de la Universidad Politécnica Estatal del Carchi. Es voluntario y toma unos 5 minutos. Sus respuestas son confidenciales: su código de estudiante se usa solo para evitar respuestas repetidas y para relacionarla con su uso del sistema; los resultados se analizan solo de forma agrupada y únicamente el investigador accede a ellos.'

/** Bloques del cuestionario: las tres subescalas y el ítem global. */
const SECTIONS: { title: string; items: typeof CSUQ_ITEMS }[] = [
  { title: CSUQ_SUBSCALE_LABELS.sysUse, items: CSUQ_ITEMS.filter((i) => i.subscale === 'sysUse') },
  { title: CSUQ_SUBSCALE_LABELS.infoQual, items: CSUQ_ITEMS.filter((i) => i.subscale === 'infoQual') },
  { title: CSUQ_SUBSCALE_LABELS.intQual, items: CSUQ_ITEMS.filter((i) => i.subscale === 'intQual') },
  { title: 'Valoración general', items: CSUQ_ITEMS.filter((i) => i.subscale === null) },
]

/** undefined = sin responder; null = «No aplica». */
type Draft = (CsuqAnswer | undefined)[]

/**
 * Página pública /encuesta (sin inicio de sesión): cuestionario de
 * usabilidad CSUQ v3. El servidor valida el código, el uso del sistema y
 * que el estudiante no haya respondido antes. Nunca se muestra el nombre.
 */
export function EncuestaPage() {
  const app = useApp()
  const { data: open, loading, error: statusError } = useLiveQuery(() => app.isCsuqOpen(), [])
  const { data: labs } = useLiveQuery(
    () => (open ? app.listLaboratories() : Promise.resolve([])),
    [open],
  )

  const [consent, setConsent] = useState(false)
  const [started, setStarted] = useState(false)
  const [studentCode, setStudentCode] = useState('')
  const [laboratoryId, setLaboratoryId] = useState('')
  const [answers, setAnswers] = useState<Draft>(() => Array(CSUQ_ITEMS.length).fill(undefined))
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ status: CsuqSubmitStatus; message: string } | null>(null)

  const answeredCount = answers.filter((a) => a !== undefined).length
  const complete = answeredCount === CSUQ_ITEMS.length
  const codeOk = /^\d{4,6}$/.test(studentCode)

  const setAnswer = (index: number, value: CsuqAnswer) =>
    setAnswers((prev) => prev.map((a, i) => (i === index ? value : a)))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!codeOk) {
      setError('El código de estudiante debe ser numérico, de 4 a 6 dígitos.')
      return
    }
    if (!complete) {
      const first = answers.findIndex((a) => a === undefined)
      setError(`Responda todas las preguntas (falta la ${first + 1}). «No aplica» también cuenta como respuesta.`)
      document.getElementById(`csuq-item-${first + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setBusy(true)
    setError(null)
    try {
      const out = await app.submitCsuq({
        studentCode,
        answers: answers.map((a) => a ?? null),
        laboratoryId: laboratoryId || null,
        comment,
      })
      if (out.status === 'invalid') {
        setError(out.message)
      } else {
        setResult(out)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la encuesta. Intente de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  function restart() {
    setResult(null)
    setStudentCode('')
    setError(null)
  }

  // ---------- Cargando ----------
  if (loading && open === null) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  // ---------- Encuesta cerrada ----------
  if (result?.status === 'closed') {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <div data-testid="csuq-closed">
          <Lock className="mx-auto mb-4 size-12 text-ink-faint" />
          <h1 className="text-xl font-bold text-ink">{CSUQ_CLOSED_MESSAGE}</h1>
          {statusError && <p className="mt-3 text-sm text-danger">{statusError}</p>}
        </div>
      </Card>
    )
  }

  // ---------- Resultado ----------
  if (result) {
    const ok = result.status === 'ok'
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <div data-testid="csuq-result" data-status={result.status}>
          {ok ? (
            <CheckCircle2 className="mx-auto mb-4 size-16 text-success" />
          ) : (
            <AlertCircle className="mx-auto mb-4 size-16 text-danger" />
          )}
          <h1 className={cn('text-xl font-bold', ok ? 'text-ink' : 'text-danger')}>{result.message}</h1>
          {ok ? (
            <p className="mt-3 text-sm text-ink-soft">Ya puede cerrar esta página.</p>
          ) : (
            <>
              <p className="mt-3 text-sm text-ink-soft">
                {result.status === 'already_answered'
                  ? 'Solo se admite una respuesta por estudiante.'
                  : 'Revise su código de estudiante. Si cree que es un error, consulte al técnico del laboratorio.'}
              </p>
              {result.status !== 'already_answered' && (
                <Button type="button" variant="outline" className="mt-5" onClick={restart}>
                  Corregir el código
                </Button>
              )}
            </>
          )}
        </div>
      </Card>
    )
  }

  // ---------- Presentación y consentimiento ----------
  if (!started) {
    return (
      <Card className="mx-auto max-w-xl p-6 sm:p-8">
        <div className="mb-5 text-center">
          <ClipboardList className="mx-auto mb-3 size-10 text-primary" />
          <h1 className="text-xl font-bold text-ink">Encuesta de usabilidad del sistema</h1>
          <p className="mt-1 text-sm text-ink-soft">Cuestionario CSUQ · 16 preguntas</p>
        </div>
        <p className="text-sm leading-relaxed text-ink" data-testid="csuq-consent-text">
          {CONSENT_TEXT}
        </p>
        <div className="mt-5">
          <Field label="Ingrese su código de estudiante" required hint="El mismo código con el que registra su ingreso al laboratorio.">
            <Input
              name="studentCodeStart"
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Ej. 8677"
              inputMode="numeric"
              autoComplete="off"
              className="h-12 text-lg"
              data-testid="csuq-code-start"
            />
          </Field>
        </div>
        {!open && (
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-canvas px-4 py-3 text-sm text-ink" data-testid="csuq-closed" role="status">
            <Lock className="mt-0.5 size-4 shrink-0 text-ink-faint" />
            <span>{CSUQ_CLOSED_MESSAGE}{statusError ? ` ${statusError}` : ''}</span>
          </div>
        )}
        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-canvas p-4">
          <input
            type="checkbox"
            name="consent"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span className="text-sm font-medium text-ink">Acepto participar voluntariamente</span>
        </label>
        <Button
          type="button"
          className="mt-5 h-12 w-full text-base"
          disabled={!consent || !open || !/^[0-9]{4,6}$/.test(studentCode)}
          onClick={() => setStarted(true)}
          data-testid="csuq-start"
        >
          Comenzar
        </Button>
      </Card>
    )
  }

  // ---------- Cuestionario ----------
  const activeLabs = (labs ?? []).filter((l) => l.isActive)
  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mx-auto max-w-xl space-y-5" data-testid="csuq-form" noValidate>
      <Card className="space-y-4 p-5 sm:p-6">
        <h1 className="text-lg font-bold text-ink">Sus datos</h1>
        <Field label="Código de estudiante" required hint="Solo números, de 4 a 6 dígitos.">
          <Input
            name="studentCode"
            value={studentCode}
            onChange={(e) => setStudentCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Ej. 8677"
            inputMode="numeric"
            autoComplete="off"
            required
            className="h-12 text-base"
          />
        </Field>
        <Field label="Laboratorio en el que usó el sistema" hint="Opcional.">
          <Select
            name="laboratoryId"
            value={laboratoryId}
            onChange={(e) => setLaboratoryId(e.target.value)}
            className="h-12 text-base"
          >
            <option value="">— Prefiero no indicarlo —</option>
            {activeLabs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} · {l.name}
              </option>
            ))}
          </Select>
        </Field>
      </Card>

      <div className="flex items-start gap-2 rounded-lg bg-primary-soft px-4 py-3 text-sm text-primary">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>
          Para cada afirmación elija de <strong>1 = {CSUQ_SCALE_LABELS.min}</strong> a{' '}
          <strong>7 = {CSUQ_SCALE_LABELS.max}</strong>, o «{CSUQ_SCALE_LABELS.notApplicable}» si no
          corresponde.
        </p>
      </div>

      {SECTIONS.map((section) => (
        <Card key={section.title} className="p-5 sm:p-6">
          <h2 className="mb-4 text-sm font-semibold tracking-wide text-primary uppercase">{section.title}</h2>
          <div className="space-y-6">
            {section.items.map((item) => (
              <ItemQuestion
                key={item.id}
                id={item.id}
                text={item.text}
                value={answers[item.id - 1]}
                onChange={(v) => setAnswer(item.id - 1, v)}
              />
            ))}
          </div>
        </Card>
      ))}

      <Card className="p-5 sm:p-6">
        <Field label="¿Qué cambiaría o mejoraría del sistema? (opcional)" hint="No escriba nombres ni datos personales.">
          <textarea
            name="comment"
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, CSUQ_COMMENT_MAX))}
            maxLength={CSUQ_COMMENT_MAX}
            rows={4}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-faint focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:text-sm"
          />
        </Field>
        <p className="mt-1 text-right text-xs text-ink-faint">
          {comment.length} / {CSUQ_COMMENT_MAX}
        </p>
      </Card>

      <div className="sticky bottom-0 -mx-4 space-y-3 border-t border-line bg-canvas/95 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        {error && (
          <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}
        <p className="text-center text-xs text-ink-soft" data-testid="csuq-progress">
          Respondidas {answeredCount} de {CSUQ_ITEMS.length}
        </p>
        <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
          {busy ? 'Enviando…' : 'Enviar respuestas'}
        </Button>
      </div>
    </form>
  )
}

function ItemQuestion({
  id,
  text,
  value,
  onChange,
}: {
  id: number
  text: string
  value: CsuqAnswer | undefined
  onChange: (value: CsuqAnswer) => void
}) {
  const name = `item-${id}`
  const option = (v: CsuqAnswer, label: string, className?: string) => {
    const key = v === null ? 'na' : String(v)
    const checked = value !== undefined && value === v
    return (
      <label
        key={key}
        data-item={id}
        data-value={key}
        className={cn(
          'flex h-12 cursor-pointer items-center justify-center rounded-lg border text-base font-semibold transition-colors select-none',
          'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40',
          checked
            ? 'border-primary bg-primary text-white'
            : 'border-line bg-surface text-ink hover:border-primary/50 hover:bg-primary-soft',
          className,
        )}
      >
        <input
          type="radio"
          name={name}
          value={key}
          checked={checked}
          onChange={() => onChange(v)}
          className="sr-only"
        />
        {label}
      </label>
    )
  }
  return (
    <fieldset id={`csuq-item-${id}`} className="scroll-mt-24">
      <legend className="mb-3 text-sm font-medium text-ink">
        <span className="mr-1 font-bold text-primary">{id}.</span>
        {text}
      </legend>
      <div className="grid grid-cols-7 gap-1.5">
        {CSUQ_SCALE_VALUES.map((v) => option(v, String(v)))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] leading-tight text-ink-faint">
        <span>{CSUQ_SCALE_LABELS.min}</span>
        <span className="text-right">{CSUQ_SCALE_LABELS.max}</span>
      </div>
      <div className="mt-2">{option(null, CSUQ_SCALE_LABELS.notApplicable, 'h-11 w-full text-sm font-medium')}</div>
    </fieldset>
  )
}
