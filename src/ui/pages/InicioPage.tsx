import { Link } from 'react-router-dom'
import { Camera, CheckCircle2, KeyRound, QrCode, ShieldCheck } from 'lucide-react'
import { Card } from '../components/primitives'

const steps = [
  {
    icon: Camera,
    title: 'Escanea el código QR',
    text: 'Abre la cámara del teléfono y apunta al código que se proyecta en la pantalla del laboratorio.',
  },
  {
    icon: KeyRound,
    title: 'Escribe tu código',
    text: 'Ingresa tu código de estudiante. Si es tu primera vez, completa también nombres, apellidos y carrera.',
  },
  {
    icon: CheckCircle2,
    title: '¡Listo!',
    text: 'Verás la confirmación con el laboratorio, la asignatura y la hora de ingreso.',
  },
]

/** Portada pública: explica el registro con QR. */
export function InicioPage() {
  return (
    <div>
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-primary text-white shadow-sm">
          <QrCode className="size-8" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Escanea el código QR del laboratorio
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-ink-soft">
          El registro de ingreso a los laboratorios de la Facultad de Mecánica se hace con tu
          teléfono, escaneando el código que el técnico proyecta durante la clase.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <Card key={title} className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
                {i + 1}
              </span>
              <Icon className="size-5 text-primary" />
            </div>
            <p className="font-semibold text-ink">{title}</p>
            <p className="mt-1 text-sm text-ink-soft">{text}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-6 flex items-start gap-3 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" />
        <div className="text-sm text-ink-soft">
          <p className="font-semibold text-ink">¿Por qué cambia el código?</p>
          <p className="mt-1">
            El código QR se renueva cada pocos segundos y solo vale durante la clase, para que el
            registro lo haga quien está en el laboratorio. ¿Sin teléfono? Pide al técnico el{' '}
            <strong>registro asistido</strong>.
          </p>
        </div>
      </Card>

      <p className="mt-8 text-center text-xs text-ink-faint">
        ¿Eres técnico o docente?{' '}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Inicia sesión
        </Link>
      </p>
    </div>
  )
}
