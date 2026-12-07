/**
 * Autenticación in-memory (pruebas y modo demo). En producción la
 * reemplaza Supabase Auth (email + contraseña): aquí solo existe para
 * que la interfaz y las pruebas funcionen sin servidor.
 */
import type { AuthGateway, AuthSession } from '@/application/ports'
import { InvalidCredentialsError } from '@/domain/errors'
import type { StorageLike } from './store'

export interface MemoryUser {
  id: string
  email: string
  password: string
}

export interface MemoryAuthGateway extends AuthGateway {
  /** Usuario con sesión iniciada (para que el «servidor» in-memory autorice). */
  currentUserId(): string | null
}

export function memoryAuthGateway(
  users: MemoryUser[],
  options: { storage?: StorageLike; key?: string } = {},
): MemoryAuthGateway {
  const key = options.key ?? 'rl_demo_auth_v1'
  const listeners = new Set<(s: AuthSession | null) => void>()
  let session: AuthSession | null = null

  const load = (): AuthSession | null => {
    if (!options.storage) return session
    const raw = options.storage.getItem(key)
    return raw ? (JSON.parse(raw) as AuthSession) : null
  }
  const save = (next: AuthSession | null) => {
    session = next
    options.storage?.setItem(key, next ? JSON.stringify(next) : '')
    for (const l of [...listeners]) l(next)
  }

  return {
    async signIn(email, password) {
      const user = users.find(
        (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
      )
      if (!user) throw new InvalidCredentialsError()
      const next = { user: { id: user.id, email: user.email } }
      save(next)
      return next
    },
    async signOut() {
      save(null)
    },
    async getSession() {
      return load()
    },
    onChange(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    currentUserId() {
      return load()?.user.id ?? null
    },
  }
}
