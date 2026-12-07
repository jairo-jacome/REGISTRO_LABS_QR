/**
 * HMAC-SHA256 con Web Crypto (disponible en navegadores en contexto
 * seguro —https o localhost— y en Node ≥ 19 como globalThis.crypto).
 * Es la misma operación que pgcrypto.hmac(..., 'sha256') en PostgreSQL.
 */
import type { HmacSha256 } from '@/domain/qrToken'

export const webCryptoHmacSha256: HmacSha256 = async (key, message) => {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new Error('Web Crypto no disponible: abre la aplicación por https o localhost.')
  }
  const cryptoKey = await subtle.importKey(
    'raw',
    key as Uint8Array<ArrayBuffer>,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(message))
  return new Uint8Array(mac)
}

/** 32 bytes aleatorios criptográficamente seguros (secreto de sesión). */
export function randomSecret(length = 32): Uint8Array {
  const bytes = new Uint8Array(length)
  globalThis.crypto.getRandomValues(bytes)
  return bytes
}
