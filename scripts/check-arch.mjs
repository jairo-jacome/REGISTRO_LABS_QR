#!/usr/bin/env node
/**
 * Verificación de la regla de dependencias de la arquitectura hexagonal.
 *
 *   domain        → solo puede importar de domain (sin paquetes externos)
 *   application   → solo domain y application (sin paquetes externos)
 *   ui            → nunca infrastructure (recibe la app por contexto React)
 *
 * Uso: node scripts/check-arch.mjs   (sale con código 1 si hay violaciones)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src')

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name)) out.push(full)
  }
  return out
}

const IMPORT_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g

/** Devuelve la capa ('domain', 'application', ...) a la que apunta un import, o 'package'. */
function targetLayer(fromFile, spec) {
  let resolved
  if (spec.startsWith('@/')) resolved = path.join(src, spec.slice(2))
  else if (spec.startsWith('.')) resolved = path.resolve(path.dirname(fromFile), spec)
  else return { layer: 'package', name: spec }
  const rel = path.relative(src, resolved)
  if (rel.startsWith('..')) return { layer: 'outside', name: spec }
  return { layer: rel.split(path.sep)[0], name: spec }
}

const RULES = {
  domain: { allowedLayers: ['domain'], allowPackages: false },
  application: { allowedLayers: ['domain', 'application'], allowPackages: false },
  ui: { forbiddenLayers: ['infrastructure'], forbiddenPackages: [/^@supabase\//] },
}

const violations = []
for (const layer of Object.keys(RULES)) {
  const dir = path.join(src, layer)
  let files = []
  try {
    files = walk(dir)
  } catch {
    continue
  }
  const rule = RULES[layer]
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2] ?? m[3]
      const target = targetLayer(file, spec)
      let bad = false
      if (rule.allowedLayers) {
        if (target.layer === 'package') bad = !rule.allowPackages
        else bad = !rule.allowedLayers.includes(target.layer)
      }
      if (rule.forbiddenLayers?.includes(target.layer)) bad = true
      if (target.layer === 'package' && rule.forbiddenPackages?.some((re) => re.test(spec))) bad = true
      if (bad) violations.push(`${path.relative(root, file)}  →  ${spec}`)
    }
  }
}

if (violations.length > 0) {
  console.error(`✗ ${violations.length} violación(es) de la regla de dependencias:`)
  for (const v of violations) console.error(`  ${v}`)
  process.exit(1)
}
console.log('✓ Regla de dependencias respetada (domain ← application ← ui/infrastructure).')
