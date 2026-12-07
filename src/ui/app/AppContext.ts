/**
 * La interfaz recibe la aplicación (casos de uso ya compuestos) por
 * contexto de React. Así ninguna página importa la infraestructura:
 * el composition root decide con qué adaptadores se construye.
 */
import { createContext, useContext } from 'react'
import type { Application } from '@/application'

export interface AppRuntime {
  app: Application
  /** 'supabase' en producción, 'demo' con adaptadores in-memory. */
  mode: 'supabase' | 'demo'
}

export const AppContext = createContext<AppRuntime | null>(null)

export function useRuntime(): AppRuntime {
  const runtime = useContext(AppContext)
  if (!runtime) throw new Error('AppContext no inicializado: envuelve la UI en <AppProvider>.')
  return runtime
}

export function useApp(): Application {
  return useRuntime().app
}
