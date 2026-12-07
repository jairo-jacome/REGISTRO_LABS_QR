import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../app/AppContext'

/**
 * Hook de consulta con soporte de tiempo real: ejecuta el fetcher y,
 * si live=true, se vuelve a ejecutar cada vez que el puerto de eventos
 * notifica un cambio en los registros de uso.
 */
export function useLiveQuery<T>(
  fetcher: () => Promise<T>,
  deps: unknown[] = [],
  options: { live?: boolean } = {},
) {
  const app = useApp()
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const previousDepsRef = useRef<unknown[] | null>(null)

  // Siempre apunta al fetcher más reciente sin re-disparar efectos:
  // los fetchers son arrows inline (identidad nueva en cada render).
  // Se sincroniza en un efecto (declarado ANTES del efecto de consulta,
  // que se ejecuta después en el mismo ciclo).
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  const runQuery = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const result = await fetcherRef.current()
      setData(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error inesperado')
    } finally {
      setLoading(false)
    }
  }, [])

  const reload = runQuery

  // Ejecuta la consulta solo cuando cambian las dependencias declaradas
  // (comparación por valor con Object.is, no por identidad del fetcher).
  useEffect(() => {
    const previousDeps = previousDepsRef.current
    const depsChanged =
      previousDeps === null ||
      previousDeps.length !== deps.length ||
      deps.some((value, index) => !Object.is(value, previousDeps[index]))

    if (!depsChanged) return

    previousDepsRef.current = deps
    void runQuery()
  })

  useEffect(() => {
    if (!options.live) return
    return app.subscribeToSessions(() => void reload())
  }, [app, options.live, reload])

  return { data, loading, error, reload }
}
