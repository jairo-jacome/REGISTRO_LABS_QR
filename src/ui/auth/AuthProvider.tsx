import { useEffect, useState, type ReactNode } from 'react'
import type { AuthSession } from '@/application/ports'
import { useApp } from '../app/AppContext'
import { AuthContext } from './AuthContext'

/**
 * Sesión del técnico/docente. La valida el servidor (Supabase Auth); la
 * interfaz solo escucha el puerto AuthGateway. Ya no hay hash de
 * credenciales en el bundle.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const app = useApp()
  const [session, setSession] = useState<AuthSession | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    void app
      .getAuthSession()
      .then((s) => {
        if (active) setSession(s)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    const unsubscribe = app.onAuthChange((s) => {
      setSession(s)
      setLoading(false)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [app])

  return <AuthContext.Provider value={{ session, loading }}>{children}</AuthContext.Provider>
}
