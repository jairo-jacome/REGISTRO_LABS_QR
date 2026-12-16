/**
 * Composición de la capa de aplicación: dado un conjunto de puertos
 * (adaptadores), construye todos los casos de uso.
 */
import type {
  CsuqSettingsPatch,
  DateRange,
  NewClassNote,
  NewLaboratory,
  NewPeriod,
  NewSubject,
  NewTeacher,
  Ports,
  UpdateLaboratory,
  UpdateSubject,
  UpdateTeacher,
} from './ports'
import { makeGetWeekSchedule } from './use-cases/getWeekSchedule'
import { makeQuickCheckIn } from './use-cases/quickCheckIn'
import { makeRegisterFirstTime } from './use-cases/registerFirstTime'
import { makeRegisterAdditionalLab } from './use-cases/registerAdditionalLab'
import { makeCheckOut } from './use-cases/checkOut'
import { makeLookupStudent } from './use-cases/lookupStudent'
import { makeGetMonitorData } from './use-cases/getMonitorData'
import { makeGetDashboardStats } from './use-cases/getDashboardStats'
import { makeCloseExpiredSessions } from './use-cases/closeExpiredSessions'
import { makeGetSessionsReport } from './use-cases/getSessionsReport'
import { makeGetAttendanceReport, makeGetPeriodAttendance } from './use-cases/getAttendanceReport'
import { makeOpenQrSession } from './use-cases/openQrSession'
import { makeCloseQrSession } from './use-cases/closeQrSession'
import { makeGetQrDisplay } from './use-cases/getQrDisplay'
import { makeScanCheckIn } from './use-cases/scanCheckIn'
import { makeGetQrStats } from './use-cases/getQrStats'
import { makeSubmitCsuq } from './use-cases/submitCsuq'
import { makeGetCsuqResults } from './use-cases/getCsuqResults'

export function createApplication(ports: Ports) {
  const closeExpiredSessions = makeCloseExpiredSessions(ports)
  const getMonitorDataRaw = makeGetMonitorData(ports)
  const getDashboardStatsRaw = makeGetDashboardStats(ports)

  return {
    // Flujos de registro del estudiante
    lookupStudent: makeLookupStudent(ports),
    quickCheckIn: makeQuickCheckIn(ports),
    registerFirstTime: makeRegisterFirstTime(ports),
    registerAdditionalLab: makeRegisterAdditionalLab(ports),
    checkOut: makeCheckOut(ports),

    // Lecturas / monitor / reportes
    // Antes de mostrar el monitor o el panel se cierran las sesiones
    // cuya clase ya terminó (el dashboard «se limpia» solo).
    closeExpiredSessions,
    getMonitorData: async () => {
      await closeExpiredSessions()
      return getMonitorDataRaw()
    },
    getDashboardStats: async () => {
      await closeExpiredSessions()
      return getDashboardStatsRaw()
    },
    getSessionsReport: makeGetSessionsReport(ports),
    getAttendanceReport: makeGetAttendanceReport(ports),
    getPeriodAttendance: makeGetPeriodAttendance(ports),
    getWeekSchedule: makeGetWeekSchedule(ports),
    addClassNote: (input: NewClassNote) => ports.classNotes.create(input),
    removeClassNote: (id: string) => ports.classNotes.delete(id),
    listStudents: () => ports.students.list(),
    searchStudents: (q: string) => ports.students.search(q),
    listLaboratories: () => ports.laboratories.list(),
    listCareers: () => ports.catalog.listCareers(),
    listSubjects: () => ports.catalog.listSubjects(),
    listTeachers: () => ports.catalog.listTeachers(),
    listPeriods: () => ports.periods.list(),
    getActivePeriod: () => ports.periods.getActive(),

    // Administración
    createPeriod: (input: NewPeriod) => ports.periods.create(input),
    activatePeriod: (id: string) => ports.periods.activate(id),
    createLaboratory: (input: NewLaboratory) => ports.laboratories.create(input),
    updateLaboratory: (input: UpdateLaboratory) => ports.laboratories.update(input),
    setLaboratoryActive: (id: string, isActive: boolean) =>
      ports.laboratories.setActive(id, isActive),
    createSubject: (input: NewSubject) => ports.catalog.createSubject(input),
    updateSubject: (input: UpdateSubject) => ports.catalog.updateSubject(input),
    createTeacher: (input: NewTeacher) => ports.catalog.createTeacher(input),
    updateTeacher: (input: UpdateTeacher) => ports.catalog.updateTeacher(input),
    deletePeriod: (id: string) => ports.periods.delete(id),
    deleteLaboratory: (id: string) => ports.laboratories.delete(id),
    deleteSubject: (id: string) => ports.catalog.deleteSubject(id),
    deleteTeacher: (id: string) => ports.catalog.deleteTeacher(id),
    deleteStudent: (id: string) => ports.students.delete(id),

    // Tiempo real
    subscribeToSessions: (onChange: () => void) => ports.events.subscribe(onChange),

    // Código QR dinámico
    openQrSession: makeOpenQrSession(ports),
    closeQrSession: makeCloseQrSession(ports),
    listActiveQrSessions: () => ports.qr.listActiveSessions(),
    getQrDisplay: makeGetQrDisplay(ports),
    scanCheckIn: makeScanCheckIn(ports),
    getQrStats: makeGetQrStats(ports),
    listScanAttempts: (range: DateRange) => ports.qr.listScanAttempts(range),

    // Encuesta de usabilidad CSUQ (temporal)
    isCsuqOpen: () => ports.survey.isOpen(),
    submitCsuq: makeSubmitCsuq(ports),
    getCsuqResults: makeGetCsuqResults(ports),
    updateCsuqSettings: (patch: CsuqSettingsPatch) => ports.survey.updateSettings(patch),
    deleteCsuqResponse: (id: string) => ports.survey.deleteResponse(id),

    // Autenticación de técnicos/docentes
    signIn: (email: string, password: string) => ports.auth.signIn(email.trim(), password),
    signOut: () => ports.auth.signOut(),
    getAuthSession: () => ports.auth.getSession(),
    onAuthChange: (listener: Parameters<Ports['auth']['onChange']>[0]) =>
      ports.auth.onChange(listener),
  }
}

export type Application = ReturnType<typeof createApplication>
