import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  Check,
  ClipboardList,
  Copy,
  Download,
  Gauge,
  Lock,
  LockOpen,
  MessageSquareText,
  Share2,
  Sigma,
  Trash2,
  Users,
} from 'lucide-react'
import { CSUQ_NORMS, CSUQ_SCALE_LABELS, CSUQ_SUBSCALE_LABELS } from '@/domain/csuq'
import { useApp } from '../app/AppContext'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
  Table,
  Td,
  Th,
} from '../components/primitives'
import { formatDateTime } from '../lib/format'
import { exportCsuqExcel } from '../lib/exportCsuq'
import { cn } from '../lib/cn'

const fmt = (v: number | null, decimals = 2) =>
  v === null
    ? '—'
    : v.toLocaleString('es-EC', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

const fmtDiff = (v: number | null) => (v === null ? '—' : `${v > 0 ? '+' : ''}${fmt(v)}`)

/**
 * Administración de la encuesta CSUQ (temporal): abrir/cerrar, enlace y
 * QR para compartir, resultados (medias vs. normas de Lewis, alfa de
 * Cronbach, medias por ítem), respuestas individuales y exportación.
 */
export function EncuestaCsuqPage() {
  const app = useApp()
  const { data, loading, error, reload } = useLiveQuery(() => app.getCsuqResults(), [])
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [qrSvg, setQrSvg] = useState('')

  const publicUrl = `${window.location.origin}/encuesta`

  useEffect(() => {
    let cancelled = false
    QRCode.toString(publicUrl, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
      .then((svg) => {
        if (!cancelled) setQrSvg(svg)
      })
      .catch(() => setQrSvg(''))
    return () => {
      cancelled = true
    }
  }, [publicUrl])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setActionError(null)
    try {
      await action()
      await reload()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo completar la acción.')
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setActionError('No se pudo copiar: selecciona el enlace y cópialo manualmente.')
    }
  }

  function handleDelete(id: string, code: string) {
    if (!window.confirm(`¿Eliminar la respuesta del código ${code}? Podrá volver a responder la encuesta. Esta acción no se puede deshacer.`)) return
    void run(() => app.deleteCsuqResponse(id))
  }

  if (loading && !data) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  const settings = data?.settings
  const summary = data?.summary
  const overall = summary?.scales.find((s) => s.scale === 'overall')

  return (
    <div>
      <PageHeader
        title="Encuesta CSUQ"
        subtitle="Cuestionario de usabilidad CSUQ v3 (temporal). Escala 1–7: menor puntaje = mejor usabilidad."
        actions={
          <Button
            variant="outline"
            disabled={!data || data.rows.length === 0}
            onClick={() => data && void exportCsuqExcel(data)}
            data-testid="csuq-export"
          >
            <Download className="size-4" />
            Exportar a Excel
          </Button>
        }
      />

      {(error || actionError) && <p className="mb-4 text-sm text-danger">{error ?? actionError}</p>}

      {settings && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <Card className="p-6 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-ink">Estado de la encuesta</p>
                <div className="mt-2" data-testid="csuq-state" data-open={settings.open ? 'true' : 'false'}>
                  {settings.open ? (
                    <Badge tone="success" className="text-sm">
                      <LockOpen className="size-3.5" /> Abierta: los estudiantes pueden responder
                    </Badge>
                  ) : (
                    <Badge tone="neutral" className="text-sm">
                      <Lock className="size-3.5" /> Cerrada: no se aceptan respuestas
                    </Badge>
                  )}
                </div>
              </div>
              <Button
                variant={settings.open ? 'danger' : 'success'}
                disabled={busy}
                onClick={() => void run(() => app.updateCsuqSettings({ open: !settings.open }))}
                data-testid="csuq-toggle"
              >
                {settings.open ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
                {settings.open ? 'Cerrar encuesta' : 'Abrir encuesta'}
              </Button>
            </div>
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-canvas p-4">
              <input
                type="checkbox"
                name="requireUsage"
                checked={settings.requireUsage}
                disabled={busy}
                onChange={(e) => void run(() => app.updateCsuqSettings({ requireUsage: e.target.checked }))}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className="text-sm">
                <span className="font-medium text-ink">Exigir registros de uso</span>
                <span className="block text-ink-soft">
                  Solo responden estudiantes con al menos un registro real en el sistema (no cuentan los simulados).
                </span>
              </span>
            </label>
            {settings.updatedAt && (
              <p className="mt-3 text-xs text-ink-faint">Último cambio: {formatDateTime(settings.updatedAt)}</p>
            )}
          </Card>

          <Card className="p-6 lg:col-span-2">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
              <Share2 className="size-4 text-primary" />
              Enlace para los estudiantes
            </h2>
            <div className="flex items-start gap-4">
              {qrSvg && (
                <div
                  className="size-28 shrink-0 rounded-lg border border-line bg-white p-1 [&>svg]:size-full"
                  data-testid="csuq-qr"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate rounded-lg bg-canvas px-3 py-2 font-mono text-xs text-ink" data-testid="csuq-link" title={publicUrl}>
                  {publicUrl}
                </p>
                <Button variant="outline" className="mt-3 h-9" onClick={() => void copyLink()}>
                  {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
                  {copied ? 'Copiado' : 'Copiar enlace'}
                </Button>
                <p className="mt-2 text-xs text-ink-faint">Sin inicio de sesión. Una respuesta por estudiante.</p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {summary && overall && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi icon={Users} label="Respuestas" value={summary.responses.toString()} testId="csuq-kpi-responses" />
            <Kpi
              icon={Gauge}
              label="Puntaje global (media)"
              value={fmt(overall.mean)}
              hint={`Norma Lewis 2002: ${fmt(CSUQ_NORMS.overall)}`}
              testId="csuq-kpi-overall"
              tone={overall.mean === null ? undefined : overall.mean <= CSUQ_NORMS.overall ? 'good' : 'bad'}
            />
            <Kpi
              icon={Sigma}
              label="α de Cronbach (global)"
              value={fmt(overall.alpha, 3)}
              hint={`n = ${overall.alphaN} casos completos`}
              testId="csuq-kpi-alpha"
            />
            <Kpi
              icon={MessageSquareText}
              label="Con comentario"
              value={(data?.rows.filter((r) => r.comment).length ?? 0).toString()}
              testId="csuq-kpi-comments"
            />
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="border-b border-line px-6 py-4">
              <h2 className="text-sm font-semibold text-ink">Puntajes por escala vs. normas</h2>
              <p className="mt-0.5 text-xs text-ink-faint">
                Media de los puntajes de los participantes (cada uno = media de sus ítems respondidos). Menor = mejor.
                α con casos completos (sin «{CSUQ_SCALE_LABELS.notApplicable}»).
              </p>
            </div>
            <Table>
              <thead>
                <tr>
                  <Th>Escala</Th>
                  <Th className="text-right">Media</Th>
                  <Th className="text-right">n</Th>
                  <Th className="text-right">Norma (Lewis 2002)</Th>
                  <Th className="text-right">Media − norma</Th>
                  <Th className="text-right">Alfa (Cronbach)</Th>
                  <Th className="text-right">n (alfa)</Th>
                </tr>
              </thead>
              <tbody data-testid="csuq-scales">
                {summary.scales.map((s) => {
                  const diff = s.mean === null ? null : s.mean - s.norm
                  return (
                    <tr key={s.scale} data-scale={s.scale} data-mean={s.mean?.toFixed(2) ?? ''}>
                      <Td className="font-medium">{CSUQ_SUBSCALE_LABELS[s.scale]}</Td>
                      <Td className="text-right font-semibold">{fmt(s.mean)}</Td>
                      <Td className="text-right text-ink-soft">{s.n}</Td>
                      <Td className="text-right text-ink-soft">{fmt(s.norm)}</Td>
                      <Td className={cn('text-right', diff !== null && (diff <= 0 ? 'text-success' : 'text-danger'))}>
                        {fmtDiff(diff)}
                      </Td>
                      <Td className="text-right">{fmt(s.alpha, 3)}</Td>
                      <Td className="text-right text-ink-soft">{s.alphaN}</Td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
          </Card>

          <Card className="mt-6 overflow-hidden">
            <div className="border-b border-line px-6 py-4">
              <h2 className="text-sm font-semibold text-ink">Media por ítem</h2>
            </div>
            <Table>
              <thead>
                <tr>
                  <Th>#</Th>
                  <Th>Ítem</Th>
                  <Th>Escala</Th>
                  <Th className="text-right">Media</Th>
                  <Th className="text-right">Respondidas</Th>
                  <Th className="text-right">No aplica</Th>
                </tr>
              </thead>
              <tbody>
                {summary.items.map((i) => (
                  <tr key={i.id}>
                    <Td className="font-semibold text-primary">{i.id}</Td>
                    <Td className="min-w-64">{i.text}</Td>
                    <Td className="whitespace-nowrap text-ink-soft">
                      {i.subscale ? CSUQ_SUBSCALE_LABELS[i.subscale] : 'Solo global'}
                    </Td>
                    <Td className="text-right font-semibold">{fmt(i.mean)}</Td>
                    <Td className="text-right text-ink-soft">{i.answered}</Td>
                    <Td className="text-right text-ink-soft">{i.notApplicable}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </>
      )}

      {data && (
        <Card className="mt-6 overflow-hidden">
          <div className="border-b border-line px-6 py-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <ClipboardList className="size-4 text-primary" />
              Respuestas ({data.rows.length})
            </h2>
          </div>
          {data.rows.length === 0 ? (
            <EmptyState message="Aún no hay respuestas." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Código</Th>
                  <Th>Carrera</Th>
                  <Th>Laboratorio</Th>
                  <Th>Fecha</Th>
                  <Th className="text-right">Usos</Th>
                  <Th className="text-right">Global</Th>
                  <Th>Comentario</Th>
                  <Th />
                </tr>
              </thead>
              <tbody data-testid="csuq-responses">
                {data.rows.map((r) => (
                  <tr key={r.id} data-code={r.studentCode}>
                    <Td className="font-mono">{r.studentCode}</Td>
                    <Td className="text-ink-soft">{r.careerName ?? '—'}</Td>
                    <Td className="text-ink-soft">{r.laboratoryCode ?? '—'}</Td>
                    <Td className="whitespace-nowrap text-ink-soft">{formatDateTime(r.createdAt)}</Td>
                    <Td className="text-right text-ink-soft">{r.usageCount}</Td>
                    <Td className="text-right font-semibold">{fmt(r.scores.overall)}</Td>
                    <Td className="max-w-sm text-sm whitespace-pre-wrap text-ink-soft">{r.comment ?? '—'}</Td>
                    <Td className="text-right">
                      <Button
                        variant="ghost"
                        className="h-8 px-2 text-danger hover:bg-danger-soft hover:text-danger"
                        disabled={busy}
                        onClick={() => handleDelete(r.id, r.studentCode)}
                        aria-label={`Eliminar la respuesta de ${r.studentCode}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      <p className="mt-6 text-xs text-ink-faint">
        Encuesta temporal: al terminar el estudio, ciérrala, exporta los resultados y elimínala con el bloque
        comentado al final de <code>supabase/migrations/csuq_survey.sql</code>.
      </p>
    </div>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  testId,
  tone,
}: {
  icon: typeof Users
  label: string
  value: string
  hint?: string
  testId: string
  tone?: 'good' | 'bad'
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-ink-soft">
        <Icon className="size-4 text-primary" />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p
        className={cn('mt-2 text-2xl font-bold', tone === 'good' ? 'text-success' : tone === 'bad' ? 'text-danger' : 'text-ink')}
        data-testid={testId}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}
    </Card>
  )
}
