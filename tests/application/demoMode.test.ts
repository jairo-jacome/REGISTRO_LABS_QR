/**
 * Modo demo: el catálogo sembrado permite registrar a cualquier hora y dos
 * «pestañas» que comparten el mismo almacenamiento ven los mismos datos.
 */
import { describe, expect, it } from 'vitest'
import { createApplication } from '@/application'
import { createMemoryPorts, type StorageLike } from '@/infrastructure/memory'
import { DEMO_ADMIN, demoSeed } from '@/infrastructure/memory/demoSeed'
import { TestClock } from '../helpers/fixtures'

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
    const subject = (await lab.listSubjects()).find((s) => s.name === 'Metrología Dimensional')!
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
