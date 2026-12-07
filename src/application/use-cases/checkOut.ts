import type { Ports } from '../ports'

/**
 * Caso de uso: registrar la salida de una sesión activa desde el monitor
 * (la registra un técnico: checkout_source = 'admin').
 */
export function makeCheckOut(ports: Pick<Ports, 'records' | 'clock'>) {
  return async function checkOut(recordId: string): Promise<void> {
    await ports.records.checkOut(recordId, ports.clock.now().toISOString(), 'admin')
  }
}
