/**
 * Autenticación del administrador.
 *
 * Las credenciales NO están en texto plano: se guarda solo el hash SHA-256
 * de "usuario|contraseña|sal". Al iniciar sesión se calcula el hash de lo
 * ingresado y se compara. La sesión persiste en localStorage.
 */
const SALT = 'registro-labs-espoch'
const ADMIN_HASH = '166e3de9db718a28a933aa202f5f419e4b4be049d09b56a78fe1be737a54d86d'
const STORAGE_KEY = 'rl_admin_session'

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function login(username: string, password: string): Promise<boolean> {
  const hash = await sha256Hex(`${username.trim()}|${password}|${SALT}`)
  if (hash !== ADMIN_HASH) return false
  localStorage.setItem(STORAGE_KEY, hash)
  return true
}

export function isLoggedIn(): boolean {
  return localStorage.getItem(STORAGE_KEY) === ADMIN_HASH
}

export function logout(): void {
  localStorage.removeItem(STORAGE_KEY)
}
