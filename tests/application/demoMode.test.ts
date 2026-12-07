/**
 * Modo demo: el catálogo sembrado permite registrar a cualquier hora y dos
 * «pestañas» que comparten el mismo almacenamiento ven los mismos datos.
 */
import { describe, expect, it } from 'vitest'
import { createApplication } from '@/application'
import { createMemoryPorts, type StorageLike } from '@/infrastructure/memory'
import { DEMO_ADMIN, demoSeed } from '@/infrastructure/memory/demoSeed'
import { TestClock } from '../helpers/fixtures'
import { readFileSync } from 'node:fs'
import { subjectLabel } from '@/domain/catalog'
import { slotInProgress } from '@/domain/schedule'

interface CatalogJson {
  laboratorios: { codigo: string }[]
  asignaturas: { lab: string; docente: string; materia: string; pao: number | null; paralelo: string | null; matriculados: number }[]
  docentes_sin_materia: { docente: string }[]
}
const catalog = JSON.parse(
  readFileSync(new URL('../../supabase/seeds/catalogo_computo.json', import.meta.url), 'utf8'),
) as CatalogJson

class FakeStorage implements StorageLike {
  private data = new Map<string, string>()
  getItem(key: string) {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.data.set(key, value)
  }
}

function tab(storage: StorageLike, clock: TestClock) {
  const { ports } = createMemoryPorts({
    initial: demoSeed(clock.now()),
    storage,
    users: [DEMO_ADMIN],
    authStorage: storage,
    clock,
  })
  return createApplication(ports)
}

describe('modo demo', () => {
  it('domingo 23:30: se abre la sesión QR y el estudiante se registra', async () => {
    const storage = new FakeStorage()
    const clock = new TestClock(new Date(2026, 11, 13, 23, 30))
    const lab = tab(storage, clock)
    await lab.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password)
    const subject = (await lab.listSubjects()).find(
      (s) => s.name === 'Fundamentos de Programación' && s.level === 1 && s.parallel === '1' && s.enrolled === 27,
    )!
    const session = await lab.openQrSession({ subjectId: subject.id, rotationSeconds: 10 })
    const { token } = await lab.getQrDisplay(session.id, 'http://localhost')

    // «Teléfono»: otra instancia sobre el mismo almacenamiento, sin sesión iniciada
    const phone = tab(storage, clock)
    const out = await phone.scanCheckIn({ token: token!, studentCode: '8677' })
    expect(out).toMatchObject({ ok: true, result: 'valid' })

    // La pantalla del laboratorio ve el contador actualizado
    expect((await lab.getQrDisplay(session.id, 'http://localhost')).registeredCount).toBe(1)
    const monitor = await lab.getMonitorData()
    expect(monitor.sessions[0]).toMatchObject({ checkinMethod: 'qr' })
  })

  it('la sesión de login demo persiste en el almacenamiento', async () => {
    const storage = new FakeStorage()
    const clock = new TestClock(new Date(2026, 11, 7, 10, 0))
    await tab(storage, clock).signIn(DEMO_ADMIN.email, DEMO_ADMIN.password)
    expect((await tab(storage, clock).getAuthSession())?.user.email).toBe(DEMO_ADMIN.email)
  })
})

describe('catálogo del modo demo', () => {
  const state = demoSeed(new Date(2026, 11, 13, 23, 30))
  const labCode = (id: string | null) => state.laboratories.find((l) => l.id === id)?.code

  it('usa los 6 laboratorios de cómputo y no los antiguos', () => {
    expect(state.laboratories.map((l) => l.code).sort()).toEqual(catalog.laboratorios.map((l) => l.codigo).sort())
    expect(state.laboratories.some((l) => l.code.startsWith('LAB-'))).toBe(false)
  })

  it('mismas asignaturas, PAO, paralelos y matriculados que el catálogo (sin la fila duplicada)', () => {
    const expected = catalog.asignaturas
      .filter((a) => !(a.lab === 'LC-MI' && a.materia === 'Ingeniería de la Fiabilidad'))
      .map((a) => `${a.lab}|${a.materia}|${a.pao}|${a.paralelo}|${a.matriculados}`)
      .sort()
    const got = state.subjects
      .map((s) => `${labCode(s.laboratoryId)}|${s.name}|${s.level}|${s.parallel}|${s.enrolled}`)
      .sort()
    expect(got).toEqual(expected)
    expect(got).toHaveLength(28)
  })

  it('los docentes son ficticios (ningún nombre real del catálogo)', () => {
    const real = new Set([...catalog.asignaturas.map((a) => a.docente), ...catalog.docentes_sin_materia.map((d) => d.docente)])
    expect(state.teachers).toHaveLength(real.size)
    for (const t of state.teachers) {
      expect(real.has(t.fullName)).toBe(false)
      expect(t.fullName).toMatch(/\(demo\)$/)
    }
  })

  it('en cada laboratorio hay una clase en curso a cualquier hora (truco de demo)', () => {
    for (const lab of state.laboratories) {
      const now = state.subjects.filter((s) => s.laboratoryId === lab.id && slotInProgress(s.schedule, new Date(2026, 11, 13, 23, 30)))
      expect(now.length, lab.code).toBe(1)
    }
    const labels = state.subjects.map(subjectLabel)
    expect(labels).toContain('Fundamentos de Programación · PAO 1 · P1')
  })
})
