/**
 * Ensamblado del conjunto completo de puertos in-memory.
 */
import type { Clock, Ports } from '@/application/ports'
import { systemClock } from '@/application/ports'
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

export interface MemoryPortsOptions {
  initial?: MemoryState
  clock?: Clock
  /** Si se indica (p. ej. window.localStorage), el estado se persiste ahí. */
  storage?: StorageLike
  storageKey?: string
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
  const ports: Ports = {
    clock,
    students: memoryStudentRepository(store, clock),
    laboratories: memoryLaboratoryRepository(store),
    catalog: memoryCatalogRepository(store),
    periods: memoryPeriodRepository(store),
    records: memoryUsageRecordRepository(store, clock),
    classNotes: memoryClassNoteRepository(store, clock),
    events: memorySessionEvents(store),
  }
  return { ports, store }
}

export { MemoryStore, emptyState, newId } from './store'
export type { MemoryState, StorageLike } from './store'
