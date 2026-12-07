/**
 * Composition root: decide con qué adaptadores se construye la aplicación.
 *
 * - VITE_DEMO_MODE=true → adaptadores in-memory sembrados con un catálogo
 *   de demostración y persistidos en localStorage (dos pestañas del mismo
 *   navegador comparten los datos). No requiere Supabase.
 * - En otro caso → Supabase (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY).
 *   Sin esas variables la interfaz muestra la pantalla de configuración.
 */
import { createApplication, type Application } from '@/application'
import { createSupabaseClient } from './supabase/client'
import { createSupabasePorts } from './supabase/repositories'
import { createMemoryPorts } from './memory'
import { DEMO_ADMIN, demoSeed } from './memory/demoSeed'

const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const mode: 'demo' | 'supabase' = demoMode ? 'demo' : 'supabase'
export const isConfigured = demoMode || Boolean(supabaseUrl && supabaseKey)

function browserStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined
  } catch {
    return undefined
  }
}

function buildApplication(): Application {
  if (demoMode) {
    const storage = browserStorage()
    const { ports } = createMemoryPorts({
      initial: demoSeed(),
      storage,
      storageKey: 'rl_demo_db_v1',
      users: [DEMO_ADMIN],
      authStorage: storage,
    })
    return createApplication(ports)
  }
  // Con la configuración ausente se crea un cliente placeholder que nunca se
  // usa: App.tsx corta el renderizado en la pantalla de configuración.
  const client = createSupabaseClient(
    supabaseUrl ?? 'https://placeholder.supabase.co',
    supabaseKey ?? 'placeholder',
  )
  return createApplication(createSupabasePorts(client))
}

export const app = buildApplication()
