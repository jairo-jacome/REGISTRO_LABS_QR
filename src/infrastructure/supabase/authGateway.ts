/**
 * Adaptador Supabase Auth (correo + contraseña) del puerto AuthGateway.
 * La validación ocurre en el servidor de Supabase: el bundle ya no
 * contiene ningún hash de credenciales. Las cuentas de técnicos/docentes
 * se crean en Supabase → Authentication → Users.
 */
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import type { AuthGateway, AuthSession } from '@/application/ports'
import { InvalidCredentialsError } from '@/domain/errors'

function toAuthSession(session: Session | null): AuthSession | null {
  if (!session) return null
  return { user: { id: session.user.id, email: session.user.email ?? '' } }
}

export function supabaseAuthGateway(sb: SupabaseClient): AuthGateway {
  return {
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password })
      if (error || !data.session) {
        if (error && error.status !== 400) throw new Error(`Supabase Auth: ${error.message}`)
        throw new InvalidCredentialsError()
      }
      return toAuthSession(data.session) as AuthSession
    },
    async signOut() {
      const { error } = await sb.auth.signOut()
      if (error) throw new Error(`Supabase Auth: ${error.message}`)
    },
    async getSession() {
      const { data } = await sb.auth.getSession()
      return toAuthSession(data.session)
    },
    onChange(listener) {
      const { data } = sb.auth.onAuthStateChange((_event, session) => listener(toAuthSession(session)))
      return () => data.subscription.unsubscribe()
    },
  }
}
