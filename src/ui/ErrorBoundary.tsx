import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/**
 * Barrera de errores: si un componente falla en producción, en lugar de
 * una pantalla en blanco se muestra un mensaje con opción de recargar.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Error no controlado en la interfaz:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center px-6">
          <div className="w-full max-w-md rounded-xl border border-line bg-surface p-8 text-center shadow-xs">
            <p className="text-3xl">⚠️</p>
            <h1 className="mt-3 text-lg font-bold text-ink">Algo salió mal</h1>
            <p className="mt-2 text-sm text-ink-soft">
              Ocurrió un error inesperado en la aplicación. Recarga la página para continuar; si
              el problema persiste, contacta al administrador.
            </p>
            <p className="mt-2 rounded bg-canvas px-3 py-2 font-mono text-xs text-ink-faint">
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:opacity-90"
            >
              Recargar página
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
