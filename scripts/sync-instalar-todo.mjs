#!/usr/bin/env node
/**
 * Mantiene supabase/INSTALAR_TODO.sql como un único archivo ejecutable en el
 * SQL Editor de Supabase (que no admite \i): copia literalmente cada archivo
 * referenciado entre los marcadores
 *
 *   -- >>> archivo: <ruta relativa a supabase/>
 *   -- <<< fin: <ruta>
 *
 * Uso:
 *   node scripts/sync-instalar-todo.mjs          # reescribe INSTALAR_TODO.sql
 *   node scripts/sync-instalar-todo.mjs --check  # falla si está desactualizado
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase')
const target = path.join(root, 'INSTALAR_TODO.sql')
const current = readFileSync(target, 'utf8')

const BLOCK = /-- >>> archivo: (\S+)\n[\s\S]*?-- <<< fin: \1\n/g
let count = 0
const next = current.replace(BLOCK, (_m, rel) => {
  count++
  const body = readFileSync(path.join(root, rel), 'utf8').replace(/\s*$/, '\n')
  return `-- >>> archivo: ${rel}\n${body}-- <<< fin: ${rel}\n`
})

if (process.argv.includes('--check')) {
  if (next !== current) {
    console.error('✗ INSTALAR_TODO.sql está desactualizado: ejecuta npm run sql:sync')
    process.exit(1)
  }
  console.log(`✓ INSTALAR_TODO.sql al día (${count} archivos incluidos)`)
} else {
  writeFileSync(target, next)
  console.log(`INSTALAR_TODO.sql regenerado (${count} archivos incluidos)`)
}
