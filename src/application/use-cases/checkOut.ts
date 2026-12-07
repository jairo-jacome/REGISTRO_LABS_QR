import type { Ports } from '../ports'

/**
 * Caso de uso: registrar la salida de una sesión activa.
 */
export function makeCheckOut(ports: Pick<Ports, 'records'>) {
  return async function checkOut(recordId: string): Promise<void> {
    await ports.records.checkOut(recordId, new Date().toISOString())
  }
}
