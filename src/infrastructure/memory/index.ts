/**
 * Ensamblado del conjunto completo de puertos in-memory (los siete
 * repositorios originales + QrGateway + SurveyGateway + AuthGateway).
 */
import type { Clock, Ports } from '@/application/ports'
import { systemClock } from '@/application/ports'
import type { HmacSha256 } from '@/domain/qrToken'
import { randomSecret as defaultRandomSecret, webCryptoHmacSha256 } from '../crypto/hmac'
import { MemoryStore, type MemoryState, type StorageLike } from './store'
import {
  memoryCatalogRepository,
  memoryClassNoteRepository,
  memoryLaboratoryRepository,
  memoryPeriodRepository,
  memorySessionEvents,
  memoryStudentRepository,
  memoryUsageRecordRepository,
} from './repositories'
import { memoryAuthGateway, type MemoryUser } from './authGateway'
import { memoryQrGateway } from './qrGateway'
import { memorySurveyGateway } from './surveyGateway'

export interface MemoryPortsOptions {
  initial?: MemoryState
  clock?: Clock
  /** Si se indica (p. ej. window.localStorage), el estado se persiste ahí. */
  storage?: StorageLike
  storageKey?: string
  /** Usuarios que pueden iniciar sesión (técnicos/docentes). */
  users?: MemoryUser[]
  /** Dónde guardar la sesión de autenticación (por defecto, solo en memoria). */
  authStorage?: StorageLike
  hmac?: HmacSha256
  randomSecret?: () => Uint8Array
}

export function createMemoryPorts(options: MemoryPortsOptions = {}): {
  ports: Ports
  store: MemoryStore
} {
  const clock = options.clock ?? systemClock
  const store = new MemoryStore(options.initial, {
    storage: options.storage,
    key: options.storageKey,
  })
  const auth = memoryAuthGateway(options.users ?? [], { storage: options.authStorage })
  const students = memoryStudentRepository(store, clock)
  const laboratories = memoryLaboratoryRepository(store)
  const catalog = memoryCatalogRepository(store)
  const periods = memoryPeriodRepository(store)
  const records = memoryUsageRecordRepository(store, clock)
  const classNotes = memoryClassNoteRepository(store, clock)

  const ports: Ports = {
    clock,
    students,
    laboratories,
    catalog,
    periods,
    records,
    classNotes,
    events: memorySessionEvents(store),
    auth,
    qr: memoryQrGateway({
      store,
      clock,
      students,
      laboratories,
      catalog,
      periods,
      records,
      classNotes,
      hmac: options.hmac ?? webCryptoHmacSha256,
      randomSecret: options.randomSecret ?? (() => defaultRandomSecret()),
      currentUserId: () => auth.currentUserId(),
    }),
    survey: memorySurveyGateway({ store, clock, currentUserId: () => auth.currentUserId() }),
  }
  return { ports, store }
}

export { MemoryStore, emptyState, newId } from './store'
export type { MemoryState, StorageLike, StoredCsuqResponse, StoredQrSession } from './store'
export type { MemoryUser } from './authGateway'
