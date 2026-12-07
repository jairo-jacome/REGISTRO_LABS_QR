import { Database, FlaskConical } from 'lucide-react'
import { Card } from './components/primitives'

/** Se muestra cuando faltan las variables de entorno de Supabase. */
export function SetupScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <Card className="w-full max-w-lg p-8">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-white">
            <FlaskConical className="size-5" />
          </div>
          <div>
            <h1 className="font-bold text-ink">Registro de Laboratorios</h1>
            <p className="text-sm text-ink-soft">Configuración pendiente</p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning">
          <Database className="mt-0.5 size-5 shrink-0" />
          <p>
            Faltan las credenciales de Supabase. La aplicación requiere una base de datos para
            funcionar.
          </p>
        </div>

        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-ink-soft">
          <li>
            Crea un proyecto en <strong>supabase.com</strong> y ejecuta{' '}
            <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs">
              supabase/schema.sql
            </code>{' '}
            en el SQL Editor.
          </li>
          <li>
            Copia <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs">.env.example</code>{' '}
            a <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs">.env</code> con tu{' '}
            <strong>URL</strong> y <strong>anon key</strong> (en producción: variables de entorno
            de Netlify/Vercel).
          </li>
          <li>Reinicia la aplicación.</li>
        </ol>
      </Card>
    </div>
  )
}
