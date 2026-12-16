import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  ClipboardPen,
  ExternalLink,
  FileBarChart2,
  FlaskConical,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Microscope,
  QrCode,
  UserSquare2,
  X,
} from 'lucide-react'
import { useRuntime } from '../app/AppContext'
import { useAuth } from '../auth/AuthContext'
import { cn } from '../lib/cn'

const mainNav = [
  { to: '/admin', label: 'Panel', icon: LayoutDashboard, end: true },
  { to: '/admin/monitor', label: 'Monitor en vivo', icon: Activity },
  { to: '/admin/qr', label: 'Sesiones QR', icon: QrCode },
  { to: '/admin/registro-asistido', label: 'Registro asistido', icon: ClipboardPen },
  { to: '/admin/calendario', label: 'Calendario', icon: CalendarDays },
  { to: '/admin/consulta', label: 'Consulta y reportes', icon: FileBarChart2 },
  { to: '/admin/indicadores-qr', label: 'Indicadores QR', icon: BarChart3 },
  { to: '/admin/encuesta-csuq', label: 'Encuesta CSUQ', icon: ClipboardList },
  { to: '/admin/estudiantes', label: 'Estudiantes', icon: GraduationCap },
]

const adminNav = [
  { to: '/admin/periodos', label: 'Períodos académicos', icon: CalendarRange },
  { to: '/admin/laboratorios', label: 'Laboratorios', icon: Microscope },
  { to: '/admin/asignaturas', label: 'Asignaturas', icon: BookOpen },
  { to: '/admin/docentes', label: 'Docentes', icon: UserSquare2 },
]

function NavItem({
  to,
  label,
  icon: Icon,
  end,
  onNavigate,
}: {
  to: string
  label: string
  icon: typeof Activity
  end?: boolean
  onNavigate: () => void
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
          isActive
            ? 'bg-primary text-white shadow-sm'
            : 'text-white/60 hover:bg-sidebar-hover hover:text-white',
        )
      }
    >
      <Icon className="size-4.5" />
      {label}
    </NavLink>
  )
}

/**
 * Vista de administrador. En pantallas grandes el menú es fijo;
 * en móvil/tablet se abre con el botón de hamburguesa.
 */
export function AppLayout() {
  const navigate = useNavigate()
  const { app, mode } = useRuntime()
  const { session } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  async function handleLogout() {
    await app.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen">
      {/* Barra superior móvil */}
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between border-b border-white/10 bg-sidebar px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary">
            <FlaskConical className="size-4" />
          </div>
          <p className="text-sm font-bold">Registro Labs</p>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="cursor-pointer rounded-lg p-2 hover:bg-sidebar-hover"
          aria-label="Abrir menú"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {/* Fondo oscuro al abrir el menú en móvil */}
      {menuOpen && (
        <div className="fixed inset-0 z-30 bg-ink/50 lg:hidden" onClick={closeMenu} />
      )}

      {/* Menú lateral: drawer en móvil, fijo en escritorio */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-y-auto bg-sidebar text-white transition-transform duration-200',
          menuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary">
              <FlaskConical className="size-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">Registro Labs</p>
              <p className="text-xs text-white/50">Facultad de Mecánica</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeMenu}
            className="cursor-pointer rounded-lg p-1.5 text-white/60 hover:bg-sidebar-hover hover:text-white lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {mainNav.map((item) => (
            <NavItem key={item.to} {...item} onNavigate={closeMenu} />
          ))}

          <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wider text-white/35 uppercase">
            Administración
          </p>
          {adminNav.map((item) => (
            <NavItem key={item.to} {...item} onNavigate={closeMenu} />
          ))}

          <div className="pt-3">
            <Link
              to="/"
              onClick={closeMenu}
              className="flex items-center gap-3 rounded-lg border border-white/10 px-3 py-2.5 text-sm font-medium text-white/60 transition-colors hover:bg-sidebar-hover hover:text-white"
            >
              <ExternalLink className="size-4.5" />
              Portada pública
            </Link>
          </div>
        </nav>

        <div className="space-y-2 px-5 py-4">
          <div
            className={cn(
              'rounded-lg px-3 py-2 text-xs',
              mode === 'demo' ? 'bg-warning/15 text-amber-300' : 'bg-success/15 text-emerald-300',
            )}
          >
            {mode === 'demo' ? 'Modo demo · datos en este navegador' : 'Conectado a Supabase'}
            {session && <span className="block truncate text-white/50">{session.user.email}</span>}
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-white/50 transition-colors hover:bg-sidebar-hover hover:text-white"
          >
            <LogOut className="size-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="flex-1 px-4 pt-18 pb-8 sm:px-6 lg:ml-64 lg:px-8 lg:pt-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
