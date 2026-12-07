import type { ReactNode } from 'react'
import { AppContext, type AppRuntime } from './AppContext'

export function AppProvider({ runtime, children }: { runtime: AppRuntime; children: ReactNode }) {
  return <AppContext.Provider value={runtime}>{children}</AppContext.Provider>
}
