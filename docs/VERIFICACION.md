# Verificación

Comandos exactos y resultados obtenidos en el entorno de desarrollo de la
copia (Ubuntu 24.04, Node 22.23, PostgreSQL 16.15 local, Chromium de
Playwright). **Nada de esto se ejecutó contra un proyecto real de Supabase.**

## 1. Instalación, build y lint

```bash
npm install          # npm ci fallaba: package-lock.json se regeneró y se versionó
npm run build        # tsc -b (app + pruebas + config) && vite build
npm run lint         # eslint .
```

Resultado: build sin errores de tipos; lint sin errores ni advertencias.
Vite mantiene la advertencia preexistente de tamaño de chunk (> 500 kB).

## 2. Regla de dependencias

```bash
npm run check:arch
```

- Antes (copia base): **11 violaciones** — `useLiveQuery.ts` y 10 páginas
  importaban `@/infrastructure/container`.
- Después: **0 violaciones** (`✓ Regla de dependencias respetada`).
- Control negativo: al inyectar temporalmente `import … from '@supabase/supabase-js'`
  en `src/domain/week.ts` y `import React from 'react'` en
  `src/application/ports.ts`, el script falló con 2 violaciones (cambios revertidos).

## 3. Pruebas unitarias y de casos de uso (Vitest)

```bash
npm test                 # vitest run
npm run test:coverage    # con cobertura v8 de src/domain y src/application
```

| Archivo | Qué cubre |
|---|---|
| `tests/domain/qrToken.test.ts` | formato, ventana de aceptación, firma, **vector dorado** (Web Crypto y node:crypto) |
| `tests/domain/qrSessionAndAttempts.test.ts` | rotación, estado de sesión, mensajes, indicadores |
| `tests/application/checkInStudent.test.ts` | regla compartida de ingreso, cierre automático, monitor/panel |
| `tests/application/qrCheckIn.test.ts` | flujo QR completo sobre adaptadores in-memory |
| `tests/application/reportsAndAdmin.test.ts` | reportes, calendario, administración |
| `tests/application/demoMode.test.ts` | catálogo demo = catálogo real (sin docentes reales), una clase en curso por laboratorio, dos «pestañas» compartiendo almacenamiento |
| `tests/domain/catalog.test.ts` | etiqueta «Nombre · PAO n · Pm» con nulos, matriculados, alta/edición con PAO/paralelo/matriculados |
| `tests/domain/schedule.test.ts` | ventana 07:00–20:00 con casos de borde, clase 17:00–19:00 y cierre automático a las 19:00 |

Resultado (tras la segunda iteración): **8 archivos, 104 pruebas, 104
correctas**; ~0,5 s de Vitest.

Cobertura (v8, `src/domain` + `src/application`):

| Ámbito | Sentencias | Ramas | Funciones | Líneas |
|---|---|---|---|---|
| domain | 96,7 % | 95,4 % | 94,2 % | 97,1 % |
| application | 93,8 % | 78,2 % | 93,4 % | 97,8 % |
| **total** | **95,1 %** | **86,7 %** | **93,8 %** | **97,5 %** |

(Primera iteración: 6 archivos, 81 pruebas; también pasaron con
`TZ=America/Guayaquil` y `TZ=Asia/Kolkata`.)

Casos QR pedidos, todos presentes en `qrCheckIn.test.ts`: escaneo válido,
token expirado, gracia del paso anterior, firma falsificada, token
malformado, sesión cerrada, replay del mismo estudiante (duplicate),
laboratorio lleno, sin período activo, estudiante nuevo, primer registro
atómico (falla por cupo → la ficha no queda creada).

## 4. Pruebas SQL contra PostgreSQL local

```bash
supabase/tests/run.sh
```

El script crea (como usuario `postgres`) un clúster temporal en `/tmp/pgqr`
(puerto 54329) y, en una base nueva por escenario, carga `bootstrap.sql`,
que simula Supabase: roles `anon`/`authenticated`/`service_role`,
`auth.uid()`/`auth.role()` leyendo `request.jwt.claims`, esquema
`extensions` con pgcrypto, los privilegios por defecto de Supabase (GRANT
ALL a anon/authenticated en objetos nuevos), la publicación
`supabase_realtime` y un stub de `pg_cron` (la extensión real no existe en
local; se elimina su `CREATE EXTENSION` al cargar).

Escenarios:
1. **migrations**: `schema.sql` → `class_notes.sql` → `auto_checkout.sql` → `subjects_level_parallel.sql` → `qr_dynamic.sql` → `rls_hardening.sql` → `seeds/catalogo_computo.sql` (dos veces).
2. **installer**: `INSTALAR_TODO.sql` ejecutado **dos veces** seguidas (idempotencia).

Antes de los escenarios, `scripts/sync-instalar-todo.mjs --check` verifica
que `INSTALAR_TODO.sql` contenga copia literal de las migraciones y la
semilla. Sobre cada escenario se ejecutan `seed_tests.sql`, `qr_tests.sql`
y `rls_tests.sql`.

Resultado: **159/159 aserciones por escenario, 318/318 en total** (~1,5 s).
(Primera iteración: 262/262.)

Semilla del catálogo (`seed_tests.sql`): 6 laboratorios LC-* y ninguno de
los antiguos; capacidad 45, ubicación y activos; 28 asignaturas; 17
docentes (2 sin asignatura); 4 carreras; 656 matriculados; «Ingeniería de
la Fiabilidad» solo en LC-IND2; 3 asignaturas sin horario y 6 sin PAO;
carrera = carrera supuesta del laboratorio; todas con docente; Programación
P1 termina a las 19:00; todas las franjas dentro de 07:00–20:00; **ningún
solape entre asignaturas de un mismo laboratorio**; período activo
Septiembre 2026 - Febrero 2027 que contiene el 7/12/2026; re-ejecutar la
semilla no duplica filas ni sobrescribe una capacidad editada. También:
checks de `enrolled ≥ 0` y `level ≥ 1`, y `qr_check_in` devuelve PAO y
paralelo.

Cubren, entre otras: firma SQL = vector dorado de TS; el token dorado
generado en TS es aceptado por `qr_check_in_at`; franja de clase y
tolerancia de 15 min; apertura (rotación inválida, fuera de hora, clase
suspendida, sesión duplicada); token vigente/gracia (35 s)/expirado (65 s)
con su edad registrada; firma falsa, paso futuro, malformado, sesión
inexistente (todos `invalid` y registrados); código inválido; aviso de
primer registro; **cupo lleno con estudiante nuevo → la ficha NO queda
creada**; carrera inexistente → `rule_rejected` sin excepción; sin período;
laboratorio cerrado; sesión activa única por laboratorio; fin de franja y
cierre manual → `session_closed`; `checkout_source = 'auto'` en el cierre
automático; por rol: anon no lee `students`/`usage_records`/`qr_sessions`/
`scan_attempts`/`teachers`, no escribe catálogos, no tiene EXECUTE en
funciones de administración ni internas y sí en `qr_check_in`; authenticated
no lee `qr_sessions.secret` ni fabrica intentos; con un GRANT accidental a
anon, RLS sigue ocultando las filas; no quedan políticas para PUBLIC.

Control negativo: al quitar temporalmente el `REVOKE … FROM anon` de
`qr_open_session` en la migración, el escenario *migrations* falló (1
aserción), como se esperaba.

## 5. Extremo a extremo (Playwright, modo demo)

```bash
npm run e2e:demo     # = npm run build:demo && node e2e/qr-demo.e2e.cjs
```

Levanta `vite preview` sobre `dist-demo` (puerto 4175) y usa Chromium.
Resultado (segunda iteración): **19/19 verificaciones correctas en ~27 s**
(incluye 21 s de espera para el token expirado). Primera iteración: 15/15.

1. `/admin` sin sesión redirige a `/login`
2. credenciales incorrectas rechazadas
3. login `admin@demo.local` / `demo1234`
4. el selector distingue «Fundamentos de Programación · PAO 1 · P1» de LC-MI (existe otra igual en LC-AUT)
5. sesión QR abierta (rotación 10 s) y token emitido en `data-token`
6. la pantalla muestra «/ 27» matriculados
7. estudiante existente se registra desde `/r?t=…`; la confirmación muestra la etiqueta con PAO y paralelo
6. el contador de la pantalla del laboratorio sube a 1
7. replay del mismo estudiante → «Ya registraste…» (`duplicate`)
8. token con la firma alterada → «El código QR no es válido…» (`invalid`)
9. estudiante nuevo: aparece el formulario de datos y queda registrado
10. token de hace > 20 s → «El código QR expiró…» (`expired`)
11. contador final = 2
12. el monitor muestra 2 ingresos con método «QR»
13. cobertura por sesión 2 / 27 = 7,4 %
14. indicadores: 1 sesión, 5 intentos, 40 % válidos
15. tras cerrar la sesión el token devuelve `session_closed`
16. sin errores de JavaScript en consola

Capturas (deviceScaleFactor 2) revisadas visualmente:

| Archivo | Contenido |
|---|---|
| `docs/capturas/01-login.png` | login con el aviso de modo demo (tras un intento con contraseña incorrecta) |
| `docs/capturas/02-qr-laboratorio.png` | pantalla del laboratorio con QR, cuenta regresiva y «0 / 27 registrados / matriculados» |
| `docs/capturas/03-escaneo-telefono.png` | formulario de escaneo en un contexto «Pixel 7» |
| `docs/capturas/04-registro-exitoso.png` | confirmación del ingreso (viewport de Pixel 7) |
| `docs/capturas/05-indicadores.png` | indicadores QR con la cobertura por sesión (página completa; el menú lateral fijo se corta en la captura de página completa) |

Nota de método: el modo demo guarda los datos en el `localStorage` del
navegador, por lo que el registro real se hace en otra pestaña del **mismo**
contexto con el viewport de Pixel 7. La captura 03 usa un contexto de
dispositivo «Pixel 7» completo (UA, táctil) con una copia del almacenamiento,
solo para la imagen.

## Limitaciones (no verificado)

- **No se ejecutó contra un proyecto real de Supabase**: los adaptadores
  `src/infrastructure/supabase/qrGateway.ts` y `authGateway.ts` compilan y
  siguen la API de supabase-js, pero no se probaron contra PostgREST/GoTrue
  reales. La simulación local de `auth.*` y de los privilegios por defecto
  es una aproximación de Supabase, no Supabase.
- **Supabase Realtime no se ejercitó** (el monitor en modo demo se actualiza
  por el evento `storage` del navegador, no por Realtime).
- `pg_cron` se sustituyó por un stub; la programación de la tarea no se probó.
- La concurrencia real (dos `qr_check_in` simultáneos sobre el último cupo)
  está protegida con `SELECT … FOR UPDATE` sobre el laboratorio y con
  índices únicos, pero **no** hay una prueba con sesiones concurrentes.
- No se probó con un teléfono físico ni con la cámara real; el e2e abre la
  URL del QR directamente.
- El registro «Primera vez» del kiosko (registro asistido) elimina la ficha
  si el ingreso falla (acción compensatoria en la aplicación), no en una
  transacción de base de datos.
- La capacidad de los 6 laboratorios (45) es un marcador provisional; no se
  verificó contra datos reales. Las decisiones sobre el catálogo (carrera
  supuesta, «Ingeniería de la Fiabilidad» solo en LC-IND2, franjas no
  cargadas) están en el README y en el encabezado de la semilla.
- `npm audit` reporta vulnerabilidades en dependencias transitivas
  preexistentes; no se abordaron.
