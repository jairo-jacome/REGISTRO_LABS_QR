import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { isLoggedIn } from './auth'

/** Protege las rutas de administración: sin sesión redirige al login. */
export function RequireAuth() {
  const location = useLocation()
  if (!isLoggedIn()) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}
