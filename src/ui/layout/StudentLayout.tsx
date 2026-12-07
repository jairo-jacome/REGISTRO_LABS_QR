import { Link, Outlet } from 'react-router-dom'
import { FlaskConical, ShieldUser } from 'lucide-react'

/**
 * Vista pública del estudiante: portada y página de escaneo del QR.
 * Sin navegación administrativa.
 */
export function StudentLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-white">
              <FlaskConical className="size-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-ink">Registro Labs</p>
              <p className="text-xs text-ink-soft">Registro de uso de laboratorios</p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="mx-auto max-w-3xl">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-line bg-surface py-3">
        <div className="mx-auto flex max-w-3xl justify-end px-6">
          <Link
            to="/admin"
            className="flex items-center gap-1.5 text-xs font-medium text-ink-faint transition-colors hover:text-primary"
          >
            <ShieldUser className="size-3.5" />
            Acceso técnicos y docentes
          </Link>
        </div>
      </footer>
    </div>
  )
}
