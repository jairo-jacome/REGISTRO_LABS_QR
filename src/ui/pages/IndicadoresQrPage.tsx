import { useMemo, useState } from 'react'
import { BarChart3, Clock3, QrCode, RotateCw, ScanLine, ShieldCheck, Users } from 'lucide-react'
import { SCAN_RESULTS, type ScanResult } from '@/domain/scanAttempt'
import { addDays, toIsoDate } from '@/domain/week'
import { useApp } from '../app/AppContext'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Spinner,
  Table,
  Td,
  Th,
} from '../components/primitives'
import { formatDateTime } from '../lib/format'

const RESULT_LABELS: Record<ScanResult, string> = {
  valid: 'Válidos',
  expired: 'Expirados',
  duplicate: 'Duplicados (replay)',
  invalid: 'Inválidos / falsificados',
  session_closed: 'Sesión cerrada',
  rule_rejected: 'Rechazados por regla',
}

const RESULT_COLORS: Record<ScanResult, string> = {
  valid: 'bg-success',
  expired: 'bg-warning',
  duplicate: 'bg-primary',
  invalid: 'bg-danger',
  session_closed: 'bg-ink-faint',
  rule_rejected: 'bg-sidebar',
}

const RESULT_TONES: Record<ScanResult, 'success' | 'warning' | 'primary' | 'danger' | 'neutral'> = {
  valid: 'success',
  expired: 'warning',
  duplicate: 'primary',
  invalid: 'danger',
  session_closed: 'neutral',
  rule_rejected: 'neutral',
}

const fmtSeconds = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('es-EC')} s`)

/**
 * Indicadores del mecanismo QR (tesis): sesiones, intentos, % válidos,
 * % rechazados por causa, mediana de la edad del token y rotación.
 */
export function IndicadoresQrPage() {
  const app = useApp()
  const today = toIsoDate(new Date())
  const [from, setFrom] = useState(addDays(today, -6))
  const [to, setTo] = useState(today)

  const range = useMemo(
    () => ({
      from: new Date(`${from}T00:00:00`).toISOString(),
      to: new Date(`${to}T23:59:59.999`).toISOString(),
    }),
    [from, to],
  )

  const { data: stats, loading, error } = useLiveQuery(() => app.getQrStats(range), [range.from, range.to], {
    live: true,
  })
  const { data: labs } = useLiveQuery(() => app.listLaboratories(), [])
  const labName = (id: string) => labs?.find((l) => l.id === id)?.code ?? '—'
  const { data: attempts } = useLiveQuery(() => app.listScanAttempts(range), [range.from, range.to], {
    live: true,
  })

  return (
    <div>
      <PageHeader
        title="Indicadores QR"
        subtitle="Efectividad del código QR dinámico como mecanismo anti-suplantación, calculada a partir de cada intento de escaneo registrado en el servidor."
        actions={
          <div className="flex flex-wrap gap-3">
            <Field label="Desde">
              <Input type="date" name="from" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-9" />
            </Field>
            <Field label="Hasta">
              <Input type="date" name="to" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-9" />
            </Field>
          </div>
        }
      />

      {error && <p className="mb-4 text-sm text-danger">{error}</p>}
      {loading && !stats ? (
        <div className="flex justify-center py-24">
          <Spinner />
        </div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-testid="qr-indicators">
            <Kpi icon={QrCode} label="Sesiones QR abiertas" value={stats.sessionsOpened.toString()} testId="kpi-sessions" />
            <Kpi icon={ScanLine} label="Intentos de escaneo" value={stats.attempts.toString()} testId="kpi-attempts"
              hint={stats.registrationPrompts ? `+${stats.registrationPrompts} avisos de primer registro` : undefined} />
            <Kpi icon={ShieldCheck} label="% válidos" value={`${stats.percent.valid}%`} testId="kpi-valid" />
            <Kpi icon={Clock3} label="Mediana edad del token" value={fmtSeconds(stats.medianTokenAgeValid)} testId="kpi-age"
              hint={`Todos los intentos: ${fmtSeconds(stats.medianTokenAgeAll)}`} />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
            <Card className="p-6 lg:col-span-3">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
                <BarChart3 className="size-4 text-primary" />
                Resultado de los intentos
              </h2>
              {stats.attempts === 0 ? (
                <EmptyState message="Sin intentos de escaneo en este rango." />
              ) : (
                <ul className="space-y-3">
                  {SCAN_RESULTS.map((r) => (
                    <li key={r} data-result={r}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="text-ink">{RESULT_LABELS[r]}</span>
                        <span className="font-semibold text-ink">
                          {stats.percent[r]}% <span className="font-normal text-ink-faint">({stats.counts[r]})</span>
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-canvas">
                        <div className={`h-full rounded-full ${RESULT_COLORS[r]}`} style={{ width: `${stats.percent[r]}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-6 lg:col-span-2">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
                <RotateCw className="size-4 text-primary" />
                Rotación del código
              </h2>
              <p className="text-3xl font-bold text-ink">{fmtSeconds(stats.rotationSeconds.average)}</p>
              <p className="text-xs text-ink-faint">promedio de las sesiones del rango</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {stats.rotationSeconds.values.map((v) => (
                  <Badge key={v} tone="primary">{v} s</Badge>
                ))}
              </div>
              <p className="mt-5 text-xs leading-relaxed text-ink-soft">
                Un token se acepta durante su paso y el siguiente (gracia): su vida útil está entre 1 y 2
                rotaciones. La edad del token mide cuánto tardó el estudiante en enviar desde que el
                código apareció en pantalla.
              </p>
            </Card>
          </div>

          <Card className="mt-6">
            <h2 className="flex items-center gap-2 px-6 pt-6 pb-1 text-sm font-semibold text-ink">
              <Users className="size-4 text-primary" />
              Cobertura de asistencia por sesión
            </h2>
            <p className="px-6 pb-2 text-xs text-ink-faint">
              Registrados con QR ÷ matriculados de la asignatura. La capacidad del laboratorio se
              sigue controlando aparte.
            </p>
            {stats.sessions.length === 0 ? (
              <EmptyState message="Sin sesiones QR en este rango." />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Apertura</Th>
                    <Th>Asignatura</Th>
                    <Th>Lab.</Th>
                    <Th className="text-right">Registrados / matriculados</Th>
                    <Th className="w-48">Cobertura</Th>
                  </tr>
                </thead>
                <tbody data-testid="qr-coverage">
                  {stats.sessions.map((s) => (
                    <tr key={s.sessionId} data-coverage={s.coveragePercent ?? ''}>
                      <Td className="whitespace-nowrap">{formatDateTime(s.openedAt)}</Td>
                      <Td>{s.subjectLabel}</Td>
                      <Td className="font-mono text-xs whitespace-nowrap">{labName(s.laboratoryId)}</Td>
                      <Td className="text-right">
                        {s.registered} / {s.enrolled ?? <span className="text-ink-faint">—</span>}
                      </Td>
                      <Td>
                        {s.coveragePercent === null ? (
                          <span className="text-xs text-ink-faint">sin matriculados</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas">
                              <div
                                className="h-full rounded-full bg-success"
                                style={{ width: `${Math.min(100, s.coveragePercent)}%` }}
                              />
                            </div>
                            <span className="w-12 text-right text-xs font-semibold">{s.coveragePercent}%</span>
                          </div>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <Card className="mt-6">
            <h2 className="px-6 pt-6 pb-2 text-sm font-semibold text-ink">Últimos intentos</h2>
            {!attempts || attempts.length === 0 ? (
              <EmptyState message="Sin intentos registrados." />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Fecha y hora</Th>
                    <Th>Resultado</Th>
                    <Th>Detalle</Th>
                    <Th className="text-right">Edad del token</Th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.slice(0, 15).map((a) => (
                    <tr key={a.id}>
                      <Td>{formatDateTime(a.createdAt)}</Td>
                      <Td>
                        <Badge tone={RESULT_TONES[a.result]}>{RESULT_LABELS[a.result]}</Badge>
                      </Td>
                      <Td className="font-mono text-xs text-ink-soft">{a.detail ?? '—'}</Td>
                      <Td className="text-right">{fmtSeconds(a.tokenAgeSeconds)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      ) : null}
    </div>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  testId,
}: {
  icon: typeof QrCode
  label: string
  value: string
  hint?: string
  testId: string
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-ink-soft">
        <Icon className="size-4 text-primary" />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-bold text-ink" data-testid={testId}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}
    </Card>
  )
}
