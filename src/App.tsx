import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { isConfigured, app, mode } from './infrastructure/container'
import { AppProvider } from './ui/app/AppProvider'
import { AuthProvider } from './ui/auth/AuthProvider'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { SetupScreen } from './ui/SetupScreen'
import { StudentLayout } from './ui/layout/StudentLayout'
import { AppLayout } from './ui/layout/AppLayout'
import { LoginPage } from './ui/auth/LoginPage'
import { RequireAuth } from './ui/auth/RequireAuth'
import { RegistroPage } from './ui/pages/RegistroPage'
import { DashboardPage } from './ui/pages/DashboardPage'
import { MonitorPage } from './ui/pages/MonitorPage'
import { CalendarioPage } from './ui/pages/CalendarioPage'
import { ConsultaPage } from './ui/pages/ConsultaPage'
import { EstudiantesPage } from './ui/pages/EstudiantesPage'
import { LaboratoriosPage } from './ui/pages/LaboratoriosPage'
import { PeriodosPage } from './ui/pages/PeriodosPage'
import { AsignaturasPage } from './ui/pages/AsignaturasPage'
import { DocentesPage } from './ui/pages/DocentesPage'
import { InicioPage } from './ui/pages/InicioPage'
import { EscanearPage } from './ui/pages/EscanearPage'
import { QrPage } from './ui/pages/QrPage'
import { IndicadoresQrPage } from './ui/pages/IndicadoresQrPage'
import { EncuestaPage } from './ui/pages/EncuestaPage'
import { EncuestaCsuqPage } from './ui/pages/EncuestaCsuqPage'

export default function App() {
  if (!isConfigured) {
    return <SetupScreen />
  }

  return (
    <AppProvider runtime={{ app, mode }}>
    <AuthProvider>
    <ErrorBoundary>
      <BrowserRouter>
      <Routes>
        {/* Vista pública del estudiante: portada, escaneo del QR y encuesta CSUQ */}
        <Route element={<StudentLayout />}>
          <Route index element={<InicioPage />} />
          <Route path="r" element={<EscanearPage />} />
          <Route path="encuesta" element={<EncuestaPage />} />
        </Route>

        {/* Login del administrador */}
        <Route path="login" element={<LoginPage />} />

        {/* Vista administrador (protegida) */}
        <Route element={<RequireAuth />}>
          <Route path="admin" element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="monitor" element={<MonitorPage />} />
            <Route path="qr" element={<QrPage />} />
            <Route path="indicadores-qr" element={<IndicadoresQrPage />} />
            <Route path="encuesta-csuq" element={<EncuestaCsuqPage />} />
            <Route path="registro-asistido" element={<RegistroPage />} />
          <Route path="calendario" element={<CalendarioPage />} />
            <Route path="consulta" element={<ConsultaPage />} />
            <Route path="estudiantes" element={<EstudiantesPage />} />
            <Route path="laboratorios" element={<LaboratoriosPage />} />
            <Route path="periodos" element={<PeriodosPage />} />
            <Route path="asignaturas" element={<AsignaturasPage />} />
            <Route path="docentes" element={<DocentesPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </BrowserRouter>
    </ErrorBoundary>
    </AuthProvider>
    </AppProvider>
  )
}
