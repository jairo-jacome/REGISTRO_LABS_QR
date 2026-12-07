import { createContext, useContext } from 'react'
import type { AuthSession } from '@/application/ports'

export interface AuthState {
  session: AuthSession | null
  /** true mientras se consulta la sesión inicial. */
  loading: boolean
}

export const AuthContext = createContext<AuthState>({ session: null, loading: true })

export function useAuth(): AuthState {
  return useContext(AuthContext)
}
