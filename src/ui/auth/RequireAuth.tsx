import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Spinner } from '../components/primitives'
import { useAuth } from './AuthContext'

/** Protege las rutas de administración: sin sesión redirige al login. */
export function RequireAuth() {
  const location = useLocation()
  const { session, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    )
  }
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}
