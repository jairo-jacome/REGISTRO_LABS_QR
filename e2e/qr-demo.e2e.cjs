/**
 * Prueba de extremo a extremo del QR dinámico en MODO DEMO (sin Supabase).
 *
 *   npm run build:demo && node e2e/qr-demo.e2e.cjs
 *
 * Usa Playwright (require('playwright'), Chromium ya instalado). Levanta
 * `vite preview` sobre dist-demo, recorre el flujo completo y guarda
 * capturas en docs/capturas/ (deviceScaleFactor 2).
 */
const { spawn } = require('node:child_process')
const path = require('node:path')
const { chromium, devices } = require('playwright')

const ROOT = path.resolve(__dirname, '..')
const PORT = Number(process.env.E2E_PORT || 4175)
const BASE = `http://localhost:${PORT}`
const SHOTS = path.join(ROOT, 'docs', 'capturas')

const results = []
function check(name, ok, info = '') {
  results.push({ name, ok: Boolean(ok), info })
  console.log(`${ok ? 'ok  ' : 'FAIL'} - ${name}${info ? ` (${info})` : ''}`)
}

async function waitForServer(url, ms = 20000) {
  const start = Date.now()
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      /* aún no responde */
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`El servidor ${url} no respondió`)
}

async function readToken(page) {
  await page.waitForFunction(
    () => document.querySelector('[data-testid=qr-display]')?.getAttribute('data-token'),
    null,
    { timeout: 10000 },
  )
  return page.getAttribute('[data-testid=qr-display]', 'data-token')
}

async function scan(page, token, code, extra) {
  await page.goto(`${BASE}/r?t=${encodeURIComponent(token)}`)
  await page.evaluate(() => localStorage.removeItem('rl_scan_draft'))
  await page.reload()
  await page.fill('input[name=studentCode]', code)
  await page.click('form[data-testid=scan-form] button[type=submit]')
  if (extra) {
    await page.waitForSelector('input[name=firstName]')
    await page.fill('input[name=firstName]', extra.firstName)
    await page.fill('input[name=lastName]', extra.lastName)
    await page.selectOption('select[name=careerId]', { index: 1 })
    await page.click('form[data-testid=scan-form] button[type=submit]')
  }
  await page.waitForSelector('[data-testid=scan-result]', { timeout: 10000 })
  return {
    result: await page.getAttribute('[data-testid=scan-result]', 'data-result'),
    text: await page.textContent('[data-testid=scan-result]'),
  }
}

/** Encuesta CSUQ en el teléfono: consentimiento, código, 16 ítems y envío. */
async function answerSurvey(page, code, { shot } = {}) {
  await page.goto(`${BASE}/encuesta`)
  await page.check('input[name=consent]')
  await page.fill('[data-testid=csuq-code-start]', code)
  await page.click('[data-testid=csuq-start]')
  await page.selectOption('select[name=laboratoryId]', { index: 1 })
  for (let i = 1; i <= 16; i++) {
    const value = i === 15 ? 'na' : String(((i * 3) % 4) + 1)
    await page.click(`label[data-item="${i}"][data-value="${value}"]`)
  }
  const progress = (await page.textContent('[data-testid=csuq-progress]')).trim()
  if (shot) await page.screenshot({ path: shot })
  await page.click('form[data-testid=csuq-form] button[type=submit]')
  await page.waitForSelector('[data-testid=csuq-result]', { timeout: 10000 })
  return {
    progress,
    status: await page.getAttribute('[data-testid=csuq-result]', 'data-status'),
    text: (await page.textContent('[data-testid=csuq-result]')).trim(),
  }
}

;(async () => {
  const server = spawn(
    process.execPath,
    [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--outDir', 'dist-demo', '--port', String(PORT), '--strictPort'],
    { cwd: ROOT, stdio: 'ignore' },
  )
  const t0 = Date.now()
  let browser
  try {
    await waitForServer(`${BASE}/`)
    browser = await chromium.launch()
    const errors = []

    // ---------- Técnico (escritorio) ----------
    const admin = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
    const page = await admin.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

    await page.goto(`${BASE}/admin`)
    await page.waitForURL('**/login')
    check('ruta /admin protegida: sin sesión redirige al login', page.url().endsWith('/login'))
    await page.fill('input[name=email]', 'admin@demo.local')
    await page.fill('input[name=password]', 'clave-incorrecta')
    await page.click('button[type=submit]')
    await page.waitForSelector('text=Correo o contraseña incorrectos.')
    check('credenciales incorrectas rechazadas', true)
    await page.fill('input[name=password]', 'demo1234')
    await page.screenshot({ path: path.join(SHOTS, '01-login.png') })
    await page.click('button[type=submit]')
    await page.waitForURL(`${BASE}/admin`)
    check('login demo (admin@demo.local) correcto', true)

    await page.goto(`${BASE}/admin/qr`)
    await page.waitForSelector('select[name=subject] option:nth-child(2)', { state: 'attached' })
    const subjectValue = await page.$eval('select[name=subject]', (sel) =>
      [...sel.options].find((o) =>
        o.textContent.startsWith('Fundamentos de Programación · PAO 1 · P1 · Laboratorio de Cómputo de Mantenimiento Industrial'),
      )?.value,
    )
    await page.selectOption('select[name=subject]', subjectValue)
    await page.fill('input[name=rotation]', '10')
    await page.click('form button[type=submit]')
    const token1 = await readToken(page)
    check('el selector distingue asignaturas homónimas por PAO, paralelo y laboratorio', Boolean(subjectValue))
    check('sesión QR abierta y token emitido', /^v1\.[0-9a-f-]{36}\.\d+\.[0-9a-f]{16}$/.test(token1), token1)
    const enrolledText = (await page.textContent('[data-testid=qr-enrolled]'))?.replace(/\s+/g, ' ').trim()
    check('la pantalla muestra registrados / matriculados (27)', enrolledText === '/ 27', enrolledText)
    await page.waitForTimeout(600)
    await page.screenshot({ path: path.join(SHOTS, '02-qr-laboratorio.png') })

    // ---------- Teléfono: captura del formulario en un dispositivo con nombre ----------
    const phoneDevice = { ...devices['Pixel 7'], deviceScaleFactor: 2 }
    const phoneCtx = await browser.newContext({ ...phoneDevice, storageState: await admin.storageState() })
    const phone = await phoneCtx.newPage()
    await phone.goto(`${BASE}/r?t=${encodeURIComponent(await readToken(page))}`)
    await phone.fill('input[name=studentCode]', '8677')
    await phone.screenshot({ path: path.join(SHOTS, '03-escaneo-telefono.png') })
    await phoneCtx.close()

    // ---------- Registro real: otra pestaña del MISMO navegador (comparte el almacenamiento demo) ----------
    const scanPage = await admin.newPage()
    scanPage.on('pageerror', (e) => errors.push(e.message))
    await scanPage.setViewportSize(devices['Pixel 7'].viewport)

    let r = await scan(scanPage, await readToken(page), '8677')
    check('estudiante existente se registra con un token vigente', r.result === 'valid', r.text.trim().slice(0, 60))
    check('la confirmación muestra la asignatura con PAO y paralelo', r.text.includes('Fundamentos de Programación · PAO 1 · P1'))
    await scanPage.screenshot({ path: path.join(SHOTS, '04-registro-exitoso.png') })

    await page.waitForFunction(() => document.querySelector('[data-testid=qr-registered]')?.textContent === '1', null, { timeout: 8000 })
    check('el contador de la pantalla del laboratorio sube a 1', true)

    r = await scan(scanPage, await readToken(page), '8677')
    check('replay del mismo estudiante → duplicado', r.result === 'duplicate' && r.text.includes('Ya registraste'), r.result)

    const good = await readToken(page)
    const tampered = good.replace(/.$/, (c) => (c === '0' ? '1' : '0'))
    r = await scan(scanPage, tampered, '9001')
    check('token alterado (firma) → rechazado como inválido', r.result === 'invalid' && r.text.includes('no es válido'), r.result)

    r = await scan(scanPage, await readToken(page), '5050', { firstName: 'Estudiante', lastName: 'Nuevo Demo' })
    check('estudiante nuevo: pide datos y registra en el mismo envío', r.result === 'valid', r.result)

    // Token expirado: rotación de 10 s → un token deja de valer a lo sumo a los 20 s
    const old = await readToken(page)
    await page.waitForTimeout(21000)
    r = await scan(scanPage, old, '9002')
    check('token de hace >20 s (rotación 10 s) → expirado', r.result === 'expired' && r.text.includes('expiró'), r.result)

    await page.waitForFunction(() => document.querySelector('[data-testid=qr-registered]')?.textContent === '2', null, { timeout: 8000 })
    check('contador final = 2 registrados', true)

    // Monitor: los registros aparecen con método QR
    const monitor = await admin.newPage()
    await monitor.goto(`${BASE}/admin/monitor`)
    await monitor.waitForSelector('text=Ana Lucía Pérez Guamán')
    const qrBadges = await monitor.locator('[data-method=qr]').count()
    check('el monitor muestra los ingresos con método «QR»', qrBadges === 2, `${qrBadges} filas QR`)

    // Indicadores
    await monitor.goto(`${BASE}/admin/indicadores-qr`)
    await monitor.waitForSelector('[data-testid=kpi-attempts]')
    await monitor.waitForTimeout(400)
    const attempts = await monitor.textContent('[data-testid=kpi-attempts]')
    const valid = await monitor.textContent('[data-testid=kpi-valid]')
    const sessions = await monitor.textContent('[data-testid=kpi-sessions]')
    const coverage = await monitor.getAttribute('[data-testid=qr-coverage] tr', 'data-coverage')
    check('cobertura por sesión = 2 / 27 = 7,4 %', coverage === '7.4', coverage)
    check('indicadores: 1 sesión, 5 intentos, 40% válidos', sessions === '1' && attempts === '5' && valid === '40%', `sesiones=${sessions} intentos=${attempts} válidos=${valid}`)
    await monitor.screenshot({ path: path.join(SHOTS, '05-indicadores.png'), fullPage: true })

    // Cerrar la sesión: el token deja de valer
    page.once('dialog', (d) => d.accept())
    const lastToken = await readToken(page)
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click()
    await page.waitForSelector('text=No hay sesiones QR abiertas.')
    r = await scan(scanPage, lastToken, '6521')
    check('sesión cerrada → el token ya no vale', r.result === 'session_closed', r.result)

    // ---------- Encuesta CSUQ (temporal) ----------
    const survey = await admin.newPage()
    survey.on('pageerror', (e) => errors.push(e.message))
    await survey.setViewportSize(devices['Pixel 7'].viewport)
    let s = await answerSurvey(survey, '9001', { shot: path.join(SHOTS, '06-encuesta-telefono.png') })
    check('encuesta: 16 de 16 respondidas («No aplica» cuenta)', s.progress === 'Respondidas 16 de 16', s.progress)
    check('encuesta: estudiante con usos en la semilla demo → registrada', s.status === 'ok' && s.text.includes('Gracias, su respuesta quedó registrada.'), s.status)
    await survey.screenshot({ path: path.join(SHOTS, '07-encuesta-registrada.png') })
    check('encuesta: no muestra el nombre del estudiante', !s.text.includes('Luis'))
    s = await answerSurvey(survey, '9001')
    check('encuesta: segundo envío del mismo código → ya respondió', s.status === 'already_answered' && s.text.includes('Este código ya respondió la encuesta.'), s.status)
    s = await answerSurvey(survey, '9002')
    check('encuesta: código sin registros de uso → no_usage', s.status === 'no_usage', s.status)

    await monitor.goto(`${BASE}/admin/encuesta-csuq`)
    await monitor.waitForSelector('[data-testid=csuq-kpi-responses]')
    const responses = await monitor.textContent('[data-testid=csuq-kpi-responses]')
    check('encuesta: el administrador ve 1 respuesta', responses === '1', responses)
    await monitor.screenshot({ path: path.join(SHOTS, '08-encuesta-resultados.png'), fullPage: true })
    const [download] = await Promise.all([monitor.waitForEvent('download'), monitor.click('[data-testid=csuq-export]')])
    const XLSX = require('xlsx')
    const wb = XLSX.readFile(await download.path())
    const rows = XLSX.utils.sheet_to_json(wb.Sheets.respuestas, { header: 1 })
    check('encuesta: Excel con hojas «respuestas» y «resumen»', wb.SheetNames.join(',') === 'respuestas,resumen', wb.SheetNames.join(','))
    check('encuesta: una fila por estudiante, ítem 15 vacío («No aplica»)',
      rows.length === 2 && rows[0][0] === 'codigo' && rows[0][5] === 'item1' && rows[0][24] === 'Overall' && String(rows[1][0]) === '9001' && rows[1][19] === undefined,
      `${rows.length} filas · ${rows[0].length} columnas`)
    await monitor.click('[data-testid=csuq-toggle]')
    await monitor.waitForSelector('[data-testid=csuq-state][data-open=false]')
    await survey.goto(`${BASE}/encuesta`)
    await survey.waitForSelector('[data-testid=csuq-closed]')
    check('encuesta cerrada desde el panel → la página pública lo indica', (await survey.textContent('[data-testid=csuq-closed]')).includes('La encuesta no está disponible en este momento.'))

    check('sin errores de JavaScript en consola', errors.length === 0, errors.join(' | '))
  } catch (e) {
    check('ejecución sin excepciones', false, e.message)
  } finally {
    await browser?.close()
    server.kill()
  }
  const failed = results.filter((x) => !x.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificaciones e2e correctas en ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  process.exit(failed ? 1 : 0)
})()
