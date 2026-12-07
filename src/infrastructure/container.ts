/**
 * Composition root: construye la aplicación con el adaptador de Supabase.
 *
 * La app REQUIERE Supabase: sin VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
 * en el entorno, la interfaz muestra la pantalla de configuración
 * (isConfigured = false) y no se realiza ninguna operación.
 */
import { createApplication } from '@/application'
import { createSupabaseClient } from './supabase/client'
import { createSupabasePorts } from './supabase/repositories'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(supabaseUrl && supabaseKey)

// Con la configuración ausente se crea un cliente placeholder que nunca se
// usa: App.tsx corta el renderizado en la pantalla de configuración.
const client = createSupabaseClient(
  supabaseUrl ?? 'https://placeholder.supabase.co',
  supabaseKey ?? 'placeholder',
)

export const app = createApplication(createSupabasePorts(client))
export const mode = 'supabase' as const
