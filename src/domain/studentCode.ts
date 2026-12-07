import { InvalidStudentCodeError } from './errors'

/**
 * Value object: código de estudiante.
 * Igual que el sistema original: solo números, de 4 a 6 dígitos.
 */
export function normalizeStudentCode(raw: string): string {
  const code = raw.trim()

  if (!/^\d{4,6}$/.test(code)) {
    throw new InvalidStudentCodeError(
      'El código de estudiante debe ser numérico, de 4 a 6 dígitos.',
    )
  }
  return code
}
