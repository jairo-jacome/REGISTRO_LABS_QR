import { describe, expect, it } from 'vitest'
import {
  assertRotationSeconds,
  DEFAULT_ROTATION_SECONDS,
  isQrSessionOpen,
  isValidRotationSeconds,
  qrSessionStatus,
} from '@/domain/qrSession'
import {
  attendanceCoverage,
  computeQrIndicators,
  validScansBySession,
  isScanResult,
  median,
  needsRegistration,
  scanMessage,
  STUDENT_NOT_REGISTERED,
  type ScanAttempt,
  type ScanResult,
} from '@/domain/scanAttempt'

describe('sesión QR', () => {
  it('rotación válida entre 10 y 120 s (enteros), por defecto 30', () => {
    expect(DEFAULT_ROTATION_SECONDS).toBe(30)
    expect(isValidRotationSeconds(10)).toBe(true)
    expect(isValidRotationSeconds(120)).toBe(true)
    expect(isValidRotationSeconds(9)).toBe(false)
    expect(isValidRotationSeconds(121)).toBe(false)
    expect(isValidRotationSeconds(30.5)).toBe(false)
    expect(assertRotationSeconds(45)).toBe(45)
    expect(() => assertRotationSeconds(5)).toThrowError(/entre 10 y 120/)
  })

  it('estado: abierta, cerrada manualmente o vencida al terminar la franja', () => {
    const now = new Date('2026-12-07T15:00:00Z')
    const base = { closedAt: null, closesAt: '2026-12-07T17:00:00Z' }
    expect(qrSessionStatus(base, now)).toBe('open')
    expect(isQrSessionOpen(base, now)).toBe(true)
    expect(qrSessionStatus({ ...base, closedAt: '2026-12-07T14:59:00Z' }, now)).toBe('closed')
    expect(qrSessionStatus({ ...base, closesAt: '2026-12-07T15:00:00Z' }, now)).toBe('expired')
  })
})

let n = 0
const attempt = (result: ScanResult, age: number | null, detail: string | null = null): ScanAttempt => ({
  id: `a${++n}`,
  sessionId: 's',
  studentId: null,
  result,
  detail,
  tokenStep: 1,
  tokenAgeSeconds: age,
  createdAt: '2026-12-07T15:00:00Z',
})

describe('intentos de escaneo e indicadores', () => {
  it('mensajes en español por resultado y motivo', () => {
    expect(scanMessage('valid', null)).toMatch(/registrado/)
    expect(scanMessage('expired', null)).toMatch(/expiró/)
    expect(scanMessage('invalid', null)).toMatch(/no es válido/)
    expect(scanMessage('duplicate', null)).toMatch(/Ya registraste/)
    expect(scanMessage('session_closed', null)).toMatch(/cerrada/)
    expect(scanMessage('rule_rejected', 'LAB_FULL')).toMatch(/capacidad/)
    expect(scanMessage('rule_rejected', 'DESCONOCIDO')).toMatch(/No se pudo/)
    expect(needsRegistration({ result: 'rule_rejected', reason: STUDENT_NOT_REGISTERED })).toBe(true)
    expect(needsRegistration({ result: 'invalid', reason: null })).toBe(false)
    expect(isScanResult('valid')).toBe(true)
    expect(isScanResult('otro')).toBe(false)
  })

  it('mediana', () => {
    expect(median([])).toBeNull()
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 3, 2])).toBe(2.5)
  })

  it('calcula los indicadores de la tesis', () => {
    const attempts = [
      attempt('valid', 4),
      attempt('valid', 10),
      attempt('valid', 20),
      attempt('expired', 70),
      attempt('duplicate', 8),
      attempt('invalid', null),
      attempt('rule_rejected', 3, STUDENT_NOT_REGISTERED), // no cuenta como intento
    ]
    const ind = computeQrIndicators([{ rotationSeconds: 30 }, { rotationSeconds: 10 }], attempts)
    expect(ind.sessionsOpened).toBe(2)
    expect(ind.attempts).toBe(6)
    expect(ind.registrationPrompts).toBe(1)
    expect(ind.counts.valid).toBe(3)
    expect(ind.percent.valid).toBe(50)
    expect(ind.percent.expired).toBe(16.7)
    expect(ind.percent.duplicate).toBe(16.7)
    expect(ind.percent.invalid).toBe(16.7)
    expect(ind.medianTokenAgeValid).toBe(10)
    expect(ind.medianTokenAgeAll).toBe(10)
    expect(ind.rotationSeconds).toEqual({ values: [10, 30], average: 20 })
  })

  it('cobertura de asistencia = registrados ÷ matriculados', () => {
    expect(attendanceCoverage(20, 27)).toBe(74.1)
    expect(attendanceCoverage(0, 27)).toBe(0)
    expect(attendanceCoverage(30, 27)).toBe(111.1)
    expect(attendanceCoverage(5, null)).toBeNull()
    expect(attendanceCoverage(5, 0)).toBeNull()
    const map = validScansBySession([attempt('valid', 1), attempt('valid', 2), attempt('expired', 3), { ...attempt('valid', 1), sessionId: null }])
    expect(map.get('s')).toBe(2)
    expect(map.size).toBe(1)
  })

  it('rango vacío', () => {
    const ind = computeQrIndicators([], [])
    expect(ind.attempts).toBe(0)
    expect(ind.percent.valid).toBe(0)
    expect(ind.medianTokenAgeValid).toBeNull()
    expect(ind.rotationSeconds.average).toBeNull()
  })
})
