/**
 * Almacén en memoria compartido por todos los adaptadores in-memory.
 *
 * - En pruebas vive solo en memoria (sin persistencia).
 * - En modo demo se persiste en `localStorage`: cada operación relee el
 *   estado, de modo que dos pestañas del mismo navegador (pantalla del QR
 *   y página de escaneo) comparten los mismos datos. El evento `storage`
 *   del navegador notifica los cambios hechos en la otra pestaña.
 */
import type { Student } from '@/domain/student'
import type { Laboratory } from '@/domain/laboratory'
import type { Career, Subject, Teacher } from '@/domain/catalog'
import type { AcademicPeriod } from '@/domain/academicPeriod'
import type { UsageRecord } from '@/domain/usageRecord'
import type { ClassNote } from '@/domain/classNote'
import type { QrSession } from '@/domain/qrSession'
import type { ScanAttempt } from '@/domain/scanAttempt'
import type { CsuqAnswer } from '@/domain/csuq'

/** Sesión QR tal como la guarda el «servidor» en memoria (incluye el secreto). */
export interface StoredQrSession extends QrSession {
  /** Secreto HMAC de 32 bytes en hexadecimal: nunca sale del adaptador. */
  secretHex: string
}

/** Configuración de la encuesta CSUQ (equivale a la fila única de survey_settings). */
export interface StoredSurveySettings {
  open: boolean
  requireUsage: boolean
  updatedAt: string | null
}

/** Respuesta CSUQ tal como la guarda el «servidor» (equivale a csuq_responses). */
export interface StoredCsuqResponse {
  id: string
  studentId: string
  laboratoryId: string | null
  answers: CsuqAnswer[]
  comment: string | null
  usageCount: number
  createdAt: string
}

export interface MemoryState {
  careers: Career[]
  teachers: Teacher[]
  laboratories: Laboratory[]
  subjects: Subject[]
  periods: AcademicPeriod[]
  students: Student[]
  records: UsageRecord[]
  classNotes: ClassNote[]
  qrSessions: StoredQrSession[]
  scanAttempts: ScanAttempt[]
  surveySettings: StoredSurveySettings
  csuqResponses: StoredCsuqResponse[]
}

export function emptyState(): MemoryState {
  return {
    careers: [],
    teachers: [],
    laboratories: [],
    subjects: [],
    periods: [],
    students: [],
    records: [],
    classNotes: [],
    qrSessions: [],
    scanAttempts: [],
    surveySettings: { open: false, requireUsage: true, updatedAt: null },
    csuqResponses: [],
  }
}

/** Subconjunto de la API de `localStorage` que se necesita. */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface MemoryStoreOptions {
  storage?: StorageLike
  key?: string
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export class MemoryStore {
  private state: MemoryState
  private readonly listeners = new Set<() => void>()
  private readonly storage?: StorageLike
  private readonly key: string

  constructor(initial: MemoryState = emptyState(), options: MemoryStoreOptions = {}) {
    this.storage = options.storage
    this.key = options.key ?? 'rl_demo_db_v1'
    this.state = clone(initial)

    if (this.storage) {
      const saved = this.storage.getItem(this.key)
      if (saved) {
        this.state = { ...emptyState(), ...(JSON.parse(saved) as Partial<MemoryState>) }
      } else {
        this.persist()
      }
      // Cambios hechos en otra pestaña del mismo navegador
      if (typeof window !== 'undefined') {
        window.addEventListener('storage', (e) => {
          if (e.key === this.key) {
            this.reload()
            this.emit()
          }
        })
      }
    }
  }

  /** Estado actual (copia de solo lectura por convención). */
  read(): MemoryState {
    this.reload()
    return this.state
  }

  /** Aplica una mutación, persiste y notifica a los suscriptores. */
  write<T>(mutate: (state: MemoryState) => T): T {
    this.reload()
    const result = mutate(this.state)
    this.persist()
    this.emit()
    return result
  }

  /**
   * Ejecuta `fn` de forma «transaccional»: si lanza, el estado vuelve a
   * como estaba antes (emula el ROLLBACK del servidor real).
   */
  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    this.reload()
    const snapshot = clone(this.state)
    try {
      return await fn()
    } catch (error) {
      this.state = snapshot
      this.persist()
      throw error
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener()
  }

  private reload(): void {
    if (!this.storage) return
    const saved = this.storage.getItem(this.key)
    if (saved) this.state = { ...emptyState(), ...(JSON.parse(saved) as Partial<MemoryState>) }
  }

  private persist(): void {
    this.storage?.setItem(this.key, JSON.stringify(this.state))
  }
}

/** UUID v4 aleatorio (también en contextos HTTP no seguros sin randomUUID). */
export function newId(): string {
  const c = globalThis.crypto
  if (typeof c?.randomUUID === 'function') return c.randomUUID()
  const bytes = new Uint8Array(16)
  c.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
