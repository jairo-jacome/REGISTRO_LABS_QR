import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  buildQrScanUrl,
  constantTimeEqual,
  evaluateQrStep,
  formatQrToken,
  hexToBytes,
  bytesToHex,
  isAcceptedStep,
  issueQrToken,
  parseQrToken,
  qrSigningMessage,
  qrStepAt,
  qrStepEndMs,
  qrStepStartMs,
  qrTokenAgeSeconds,
  secondsUntilNextRotation,
  signQrStep,
  verifyQrSignature,
  type HmacSha256,
} from '@/domain/qrToken'
import { webCryptoHmacSha256 } from '@/infrastructure/crypto/hmac'

/**
 * VECTOR DORADO compartido con supabase/tests/qr_tests.sql:
 * la misma entrada debe producir la misma firma en TypeScript y en SQL.
 */
const GOLDEN = {
  secretHex: '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f',
  sessionId: '11111111-2222-4333-8444-555555555555',
  step: 58123456,
  signature: '32b3829aac487819',
  token: 'v1.11111111-2222-4333-8444-555555555555.58123456.32b3829aac487819',
}

const nodeHmac: HmacSha256 = async (key, message) =>
  new Uint8Array(createHmac('sha256', key).update(message).digest())

describe('token QR · vector dorado', () => {
  it('Web Crypto produce la firma dorada', async () => {
    const sig = await signQrStep(webCryptoHmacSha256, hexToBytes(GOLDEN.secretHex), GOLDEN.sessionId, GOLDEN.step)
    expect(sig).toBe(GOLDEN.signature)
  })

  it('node:crypto produce la misma firma (implementación independiente)', async () => {
    const sig = await signQrStep(nodeHmac, hexToBytes(GOLDEN.secretHex), GOLDEN.sessionId, GOLDEN.step)
    expect(sig).toBe(GOLDEN.signature)
  })

  it('issueQrToken arma el token completo v1.<uuid>.<step>.<sig>', async () => {
    const token = await issueQrToken(webCryptoHmacSha256, hexToBytes(GOLDEN.secretHex), GOLDEN.sessionId, GOLDEN.step)
    expect(token).toBe(GOLDEN.token)
    expect(qrSigningMessage(GOLDEN.sessionId, GOLDEN.step)).toBe(`${GOLDEN.sessionId}.${GOLDEN.step}`)
  })
})

describe('token QR · formato', () => {
  it('parsea y vuelve a formatear', () => {
    const parts = parseQrToken(GOLDEN.token)
    expect(parts).toEqual({ sessionId: GOLDEN.sessionId, step: GOLDEN.step, signature: GOLDEN.signature })
    expect(formatQrToken(parts!)).toBe(GOLDEN.token)
  })

  it.each([
    ['', 'vacío'],
    ['v2.11111111-2222-4333-8444-555555555555.1.32b3829aac487819', 'otra versión'],
    ['v1.no-es-uuid.1.32b3829aac487819', 'uuid inválido'],
    ['v1.11111111-2222-4333-8444-555555555555.-1.32b3829aac487819', 'paso negativo'],
    ['v1.11111111-2222-4333-8444-555555555555.01.32b3829aac487819', 'paso con cero a la izquierda'],
    ['v1.11111111-2222-4333-8444-555555555555.1.32B3829AAC487819', 'firma en mayúsculas'],
    ['v1.11111111-2222-4333-8444-555555555555.1.32b3829aac48781', 'firma corta'],
    ['v1.11111111-2222-4333-8444-555555555555.1.32b3829aac487819.x', 'partes de más'],
    ["v1.11111111-2222-4333-8444-555555555555.1.32b3829aac487819' or 1=1", 'inyección'],
  ])('rechaza %s (%s)', (raw) => {
    expect(parseQrToken(raw)).toBeNull()
  })

  it('rechaza valores que no son texto', () => {
    expect(parseQrToken(undefined)).toBeNull()
    expect(parseQrToken(null)).toBeNull()
  })

  it('construye la URL /r?t=<token>', () => {
    expect(buildQrScanUrl('https://labs.example.edu/', GOLDEN.token)).toBe(
      `https://labs.example.edu/r?t=${GOLDEN.token}`,
    )
  })

  it('hex ↔ bytes', () => {
    expect(bytesToHex(hexToBytes(GOLDEN.secretHex))).toBe(GOLDEN.secretHex)
    expect(() => hexToBytes('abc')).toThrow()
  })
})

describe('token QR · pasos y ventana de aceptación', () => {
  const rot = 30
  const t0 = 1_700_000_010_000 // múltiplo de 30 s

  it('calcula el paso, sus límites y la cuenta regresiva', () => {
    const step = qrStepAt(t0, rot)
    expect(step).toBe(Math.floor(1_700_000_010 / 30))
    expect(qrStepStartMs(step, rot)).toBeLessThanOrEqual(t0)
    expect(qrStepEndMs(step, rot) - qrStepStartMs(step, rot)).toBe(30_000)
    expect(secondsUntilNextRotation(qrStepStartMs(step, rot), rot)).toBe(30)
    expect(secondsUntilNextRotation(qrStepStartMs(step, rot) + 29_500, rot)).toBe(1)
  })

  it('acepta el paso actual y el anterior (gracia); rechaza el antepenúltimo y los futuros', () => {
    const step = qrStepAt(t0, rot)
    expect(evaluateQrStep(step, t0, rot).verdict).toBe('current')
    expect(evaluateQrStep(step - 1, t0, rot).verdict).toBe('grace')
    expect(evaluateQrStep(step - 2, t0, rot).verdict).toBe('expired')
    expect(evaluateQrStep(step + 1, t0, rot).verdict).toBe('future')
    expect(isAcceptedStep('current')).toBe(true)
    expect(isAcceptedStep('grace')).toBe(true)
    expect(isAcceptedStep('expired')).toBe(false)
    expect(isAcceptedStep('future')).toBe(false)
  })

  it('la edad del token cuenta desde el inicio de su paso', () => {
    const step = qrStepAt(t0, rot)
    const start = qrStepStartMs(step, rot)
    expect(qrTokenAgeSeconds(step, start + 12_900, rot)).toBe(12)
    expect(evaluateQrStep(step - 1, start + 5_000, rot).ageSeconds).toBe(35)
  })
})

describe('token QR · verificación de firma', () => {
  it('acepta la firma correcta y rechaza una alterada o con otro secreto', async () => {
    const secret = hexToBytes(GOLDEN.secretHex)
    const parts = parseQrToken(GOLDEN.token)!
    expect(await verifyQrSignature(webCryptoHmacSha256, secret, parts)).toBe(true)
    expect(await verifyQrSignature(webCryptoHmacSha256, secret, { ...parts, signature: '0000000000000000' })).toBe(false)
    expect(await verifyQrSignature(webCryptoHmacSha256, secret, { ...parts, step: parts.step + 1 })).toBe(false)
    const other = new Uint8Array(32).fill(7)
    expect(await verifyQrSignature(webCryptoHmacSha256, other, parts)).toBe(false)
  })

  it('constantTimeEqual', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true)
    expect(constantTimeEqual('abc', 'abd')).toBe(false)
    expect(constantTimeEqual('abc', 'ab')).toBe(false)
  })
})
