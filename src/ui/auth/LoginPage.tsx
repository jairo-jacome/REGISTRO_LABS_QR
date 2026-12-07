import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, FlaskConical, Lock } from 'lucide-react'
import { Button, Card, Field, Input } from '../components/primitives'
import { useApp, useRuntime } from '../app/AppContext'

export function LoginPage() {
  const app = useApp()
  const { mode } = useRuntime()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await app.signIn(email, password)
      const from = (location.state as { from?: string } | null)?.from ?? '/admin'
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <Card className="w-full max-w-sm p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-primary text-white">
            <FlaskConical className="size-6" />
          </div>
          <h1 className="text-lg font-bold text-ink">Acceso de técnicos y docentes</h1>
          <p className="mt-1 text-sm text-ink-soft">Registro de Laboratorios · Facultad de Mecánica</p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Field label="Correo" required>
            <Input
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
              autoFocus
            />
          </Field>
          <Field label="Contraseña" required>
            <Input
              type="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>

          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={busy}>
            <Lock className="size-4" />
            {busy ? 'Verificando…' : 'Ingresar'}
          </Button>
        </form>

        {mode === 'demo' && (
          <p className="mt-5 rounded-lg bg-primary-soft px-4 py-3 text-xs text-primary">
            <strong>Modo demo</strong> (datos en este navegador): ingresa con{' '}
            <code className="font-mono">admin@demo.local</code> /{' '}
            <code className="font-mono">demo1234</code>.
          </p>
        )}
      </Card>
    </div>
  )
}
