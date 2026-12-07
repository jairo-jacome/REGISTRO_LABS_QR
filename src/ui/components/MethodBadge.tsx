import { QrCode, UserCheck, Keyboard } from 'lucide-react'
import {
  CHECKIN_METHOD_LABELS,
  CHECKOUT_SOURCE_LABELS,
  type CheckinMethod,
  type CheckoutSource,
} from '@/domain/usageRecord'
import { Badge } from './primitives'

const ICONS = { qr: QrCode, assisted: UserCheck, manual: Keyboard } as const
const TONES = { qr: 'primary', assisted: 'warning', manual: 'neutral' } as const

/** Cómo se registró el ingreso: QR, asistido por el técnico o manual (kiosko). */
export function MethodBadge({ method }: { method: CheckinMethod }) {
  const Icon = ICONS[method]
  return (
    <Badge tone={TONES[method]} className="whitespace-nowrap" >
      <Icon className="size-3" />
      <span data-method={method}>{CHECKIN_METHOD_LABELS[method]}</span>
    </Badge>
  )
}

export function CheckoutSourceText({ source }: { source: CheckoutSource | null }) {
  if (!source) return null
  return <span className="text-[11px] text-ink-faint">({CHECKOUT_SOURCE_LABELS[source].toLowerCase()})</span>
}
