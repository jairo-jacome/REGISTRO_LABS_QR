# Historias de usuario — módulo de código QR dinámico

Backlog de lo implementado en esta copia, una historia por commit, listo
para cargar en un tablero Kanban. No se registran fechas ni tiempos de
ciclo: deben tomarse del propio tablero/historial de git.

Formato: *Como … quiero … para …* + criterios de aceptación (CA)
verificables. Entre corchetes, cómo se verificó.

---

## HU-01 · Pruebas automatizadas y adaptadores in-memory
**Como** desarrollador **quiero** poder ejecutar la lógica de negocio sin Supabase
**para** detectar regresiones antes de desplegar.

- CA1: `npm ci` vuelve a funcionar (lockfile regenerado). [npm install + commit]
- CA2: `npm test` ejecuta Vitest; `npm run test:coverage` reporta cobertura v8 de domain + application.
- CA3: los siete puertos existentes tienen un adaptador in-memory con el mismo contrato.
- CA4: los casos de uso no llaman a `new Date()` directamente: reciben un puerto `Clock`.
- CA5: la regla compartida de ingreso tiene pruebas: período activo, asignatura/laboratorio, horario (±15 min), clase suspendida, laboratorio cerrado/lleno, misma sesión activa, registro rápido vs. «otro laboratorio», cierre automático. [tests/application/checkInStudent.test.ts]

## HU-02 · Regla de dependencias verificable
**Como** autor de la tesis **quiero** demostrar que la arquitectura hexagonal se respeta
**para** sustentarla con evidencia y no solo con un diagrama.

- CA1: ninguna página importa `@/infrastructure/*`; la aplicación llega por contexto de React (`useApp()`). [11 → 0 violaciones]
- CA2: `npm run check:arch` falla si domain/application importan infraestructura, UI, React, Supabase o cualquier paquete externo, o si la UI importa infraestructura. [probado inyectando dos violaciones]

## HU-03 · Token QR firmado (dominio)
**Como** técnico **quiero** que el QR no se pueda falsificar ni reutilizar fuera de su ventana
**para** que solo registre quien lo ve en el laboratorio.

- CA1: formato `v1.<uuid>.<step>.<sig>`; el análisis rechaza cualquier variación (versión, uuid, paso, mayúsculas, longitud, partes extra).
- CA2: `step = floor(epoch/rotación)`; se acepta el paso actual y el anterior; los anteriores son `expired`, los futuros `invalid`.
- CA3: firma = 16 hex de HMAC-SHA256; comparación en tiempo constante; el dominio no importa ninguna librería (HMAC inyectado).
- CA4: vector dorado idéntico con Web Crypto y `node:crypto`. [tests/domain/qrToken.test.ts]
- CA5: rotación válida 10–120 s, 30 por defecto; resultados `valid | expired | invalid | duplicate | session_closed | rule_rejected` con edad del token.

## HU-04 · Servidor QR en PostgreSQL
**Como** responsable del sistema **quiero** que los tokens se emitan y validen en el servidor
**para** que el navegador nunca tenga el secreto.

- CA1: tablas `qr_sessions` (secreto de 32 bytes, rotación 10–120, `closes_at` = fin de franja) y `scan_attempts`; `usage_records` gana `checkin_method`, `qr_session_id`, `checkout_source`.
- CA2: `qr_open_session`, `qr_close_session`, `qr_current_token` (authenticated) y `qr_check_in` (anon), todas `SECURITY DEFINER` con `search_path` fijo.
- CA3: `qr_check_in` nunca lanza por resultados de negocio y siempre deja el intento en `scan_attempts`.
- CA4: reglas en SQL: período activo, sesión abierta y en franja, clase no suspendida, laboratorio activo, cupo con bloqueo de fila, un registro por estudiante y sesión, sesión activa única (`unique_violation` → `duplicate`), formato de código.
- CA5: si el primer ingreso de un estudiante nuevo falla, su ficha no queda creada.
- CA6: el cierre automático marca `checkout_source = 'auto'`.
- CA7: la firma SQL coincide con el vector dorado de TypeScript. [supabase/tests/qr_tests.sql]

## HU-05 · Endurecimiento de RLS
**Como** institución **quiero** que la clave pública (anon) no permita leer ni modificar datos personales
**para** proteger a los estudiantes.

- CA1: no queda ninguna política `using (true)` para todos los roles.
- CA2: anon solo lee carreras, asignaturas, laboratorios, períodos y notas de clase; no accede a `students`, `usage_records`, `teachers`, `qr_sessions`, `scan_attempts`.
- CA3: anon no puede ejecutar las funciones de administración ni las internas; sí `qr_check_in`.
- CA4: authenticated administra las tablas de negocio pero no puede leer `qr_sessions.secret` ni escribir intentos.
- CA5: `INSTALAR_TODO.sql` instala todo en una base vacía y puede ejecutarse dos veces. [supabase/tests/run.sh, escenario installer]

## HU-06 · Puertos QrGateway y AuthGateway
**Como** desarrollador **quiero** que la aplicación dependa de puertos y no de Supabase
**para** poder probar el flujo QR completo y cambiar de proveedor.

- CA1: puertos `QrGateway` y `AuthGateway`; casos de uso `openQrSession`, `closeQrSession`, `getQrDisplay`, `scanCheckIn`, `getQrStats` conectados en `createApplication`.
- CA2: adaptadores Supabase (RPC + Supabase Auth) y adaptadores in-memory que emulan el servidor.
- CA3: pruebas: escaneo válido, gracia, expirado, firma falsificada, otro secreto, paso futuro, malformado, sesión cerrada, fin de franja, replay, laboratorio lleno, sin período, código inválido, primer registro, primer registro atómico, escaneo anónimo, indicadores. [tests/application/qrCheckIn.test.ts]
- CA4: registro asistido → `assisted`; salida desde el monitor → `admin`.

## HU-07 · Inicio de sesión validado en el servidor
**Como** técnico **quiero** iniciar sesión con mi correo y contraseña de Supabase Auth
**para** que las credenciales no estén en el código del navegador.

- CA1: se elimina el hash SHA-256 del bundle (`src/ui/auth/auth.ts`).
- CA2: las rutas `/admin/*` redirigen a `/login` sin sesión; credenciales incorrectas muestran «Correo o contraseña incorrectos.». [e2e]
- CA3: «Cerrar sesión» invalida la sesión vía `signOut()`.

## HU-08 · Modo demo
**Como** tesista **quiero** ejecutar la interfaz completa sin Supabase
**para** demostrarla y probarla de extremo a extremo.

- CA1: `VITE_DEMO_MODE=true` usa adaptadores in-memory persistidos en `localStorage`.
- CA2: catálogo con período activo, 4 laboratorios, asignaturas con clase a cualquier hora, estudiantes ficticios y `admin@demo.local` / `demo1234`.
- CA3: dos pestañas del mismo navegador comparten los datos. [tests/application/demoMode.test.ts + e2e]

## HU-09 · Interfaz del QR dinámico
**Como** técnico **quiero** proyectar un QR que rota y ver cuántos se registraron;
**como** estudiante **quiero** registrarme desde el teléfono.

- CA1: `/admin/qr` abre/cierra sesiones, muestra el QR (paquete `qrcode`), cuenta regresiva, contador y `data-token`.
- CA2: `/r?t=` pide el código y, si es la primera vez, nombres, apellidos y carrera; muestra éxito o un error claro en español.
- CA3: `/` explica «Escanea el código QR del laboratorio»; el kiosko pasa a «Registro asistido» en el área autenticada.
- CA4: monitor, panel y consulta muestran el método de ingreso. [e2e: 2 filas «QR» en el monitor]

## HU-10 · Indicadores QR
**Como** autor de la tesis **quiero** indicadores por rango de fechas
**para** evaluar el mecanismo.

- CA1: sesiones abiertas, intentos, % válidos, % por causa de rechazo, mediana de edad del token, rotación.
- CA2: los avisos de primer registro se cuentan aparte. [e2e: 1 sesión, 5 intentos, 40 % válidos]

## HU-11 · Verificación de extremo a extremo y documentación
**Como** tesista **quiero** evidencia reproducible del funcionamiento
**para** incluirla en la memoria.

- CA1: `npm run e2e:demo` recorre login, apertura de sesión, registro, contador, replay, token alterado, primer registro, token expirado, monitor, indicadores y cierre.
- CA2: capturas en `docs/capturas/` (deviceScaleFactor 2; formulario en «Pixel 7»).
- CA3: README con flujo, diseño del token, modelo de amenazas honesto y puesta en marcha; `docs/VERIFICACION.md` con comandos y resultados.

---

# Segunda iteración: catálogo real de laboratorios de cómputo

## HU-12 · PAO, paralelo y matriculados en las asignaturas
**Como** técnico **quiero** distinguir asignaturas con el mismo nombre
**para** no abrir la sesión QR ni reportar la clase equivocada.

- CA1: `subjects` gana `level` (PAO, ≥ 1), `parallel` y `enrolled` (≥ 0), todos opcionales; migración idempotente, `schema.sql` e `INSTALAR_TODO.sql`. [seed_tests/qr_tests: checks y nulls]
- CA2: en registro asistido, selector y pantalla del QR, monitor, consulta/exportaciones, calendario, docentes y confirmación del teléfono la asignatura se muestra como «Nombre · PAO n · Pm»; sin PAO o paralelo se omite esa parte. [tests/domain/catalog.test.ts, e2e]
- CA3: el formulario de Asignaturas permite editar PAO, paralelo y matriculados.

## HU-13 · Ventana horaria 07:00–20:00
**Como** administrador **quiero** registrar clases que terminan a las 19:00
**para** que el catálogo real quepa en el sistema.

- CA1: selectores de 07:00 a 20:00; `isValidSlot` acepta hasta 20:00 y rechaza antes de 07:00 o después de 20:00. [tests/domain/schedule.test.ts]
- CA2: una clase de 17:00–19:00 admite registro a las 18:30 y el cierre automático usa las 19:00 (TS y SQL).

## HU-14 · Semilla del catálogo de cómputo
**Como** institución **quiero** que una instalación nueva tenga los laboratorios, docentes y asignaturas reales
**para** empezar a usar el sistema sin cargar datos a mano.

- CA1: 6 laboratorios LC-*, sin los 4 antiguos; capacidad 45 marcada como provisional.
- CA2: 4 carreras, 17 docentes (2 sin asignatura), 28 asignaturas con PAO, paralelo, matriculados y horario; carrera = carrera supuesta del laboratorio (comentado).
- CA3: «Ingeniería de la Fiabilidad» solo en LC-IND2 (comentado como pendiente de confirmar); asignaturas sin horario con horario vacío.
- CA4: ninguna pareja de asignaturas se solapa en el mismo laboratorio.
- CA5: período activo «Septiembre 2026 - Febrero 2027».
- CA6: re-ejecutar la semilla no duplica filas ni sobrescribe ediciones. [supabase/tests/seed_tests.sql]

## HU-15 · Registrados / matriculados y cobertura
**Como** docente **quiero** ver cuántos de mis matriculados se registraron
**para** medir la asistencia de la clase.

- CA1: la pantalla del QR muestra «registrados / matriculados» cuando se conocen los matriculados. [e2e: «/ 27»]
- CA2: Indicadores QR muestra por sesión registrados ÷ matriculados en %; la regla de capacidad no cambia. [e2e: 2/27 = 7,4 %]

## HU-16 · Modo demo con el catálogo de cómputo
**Como** tesista **quiero** que la demo use los laboratorios y asignaturas reales sin exponer nombres de docentes.

- CA1: mismos 6 laboratorios y 28 asignaturas (nombre, PAO, paralelo, matriculados, horario). [tests/application/demoMode.test.ts]
- CA2: docentes ficticios; ningún nombre real del catálogo en el bundle demo.
- CA3: en cada laboratorio una clase está en curso a cualquier hora.

## HU-17 · Verificación y documentación del catálogo
- CA1: build, lint, check:arch, Vitest, pruebas SQL y e2e en verde; capturas regeneradas y revisadas.
- CA2: README (laboratorios, horario, semilla, cómo editar la capacidad), este backlog y `docs/VERIFICACION.md` actualizados.

---

# Tercera iteración: evaluación de usabilidad

## HU-19 · Encuesta de usabilidad CSUQ (temporal)
**Como** investigador **quiero** que los estudiantes que usaron el sistema respondan el cuestionario CSUQ v3 desde su teléfono
**para** evaluar la usabilidad del registro con QR y compararla con las normas de Lewis (2002).

- CA1: `/encuesta` es pública (sin login), pensada para el teléfono: si está cerrada muestra «La encuesta no está disponible en este momento.»; si no, muestra el texto de consentimiento y exige «Acepto participar voluntariamente». [e2e]
- CA2: pide el código (4–6 dígitos), el laboratorio (opcional, laboratorios activos), los 16 ítems agrupados por subescala con 1–7 y «No aplica» (todos obligatorios; «No aplica» cuenta) y un comentario opcional de hasta 1000 caracteres. [e2e: «Respondidas 16 de 16»]
- CA3: el servidor (`csuq_submit`) valida todo y responde `ok`, `not_registered`, `already_answered`, `no_usage`, `closed` o `invalid`, cada uno con su mensaje; nunca se muestra el nombre del estudiante. [supabase/tests/csuq_tests.sql, tests/application/csuqSurvey.test.ts, e2e]
- CA4: una sola respuesta por estudiante registrado (`unique`), guardada con `usage_count` = registros de uso reales al responder; las filas simuladas no cuentan. [csuq_tests.sql]
- CA5: `anon` no lee `csuq_responses` ni `survey_settings`; solo ejecuta `csuq_status()` y `csuq_submit()`. `authenticated` lee y borra respuestas y abre/cierra la encuesta. [csuq_tests.sql]
- CA6: `/admin/encuesta-csuq` permite abrir/cerrar, exigir o no registros de uso, copiar el enlace y ver su QR; muestra respuestas, media global vs. 2,82, medias por subescala vs. normas con alfa de Cronbach y n de casos completos («—» si n < 2 o varianza 0), media por ítem y la lista de respuestas con opción de eliminar (con confirmación). [tests/domain/csuq.test.ts: puntajes y alfa calculados a mano]
- CA7: *Exportar a Excel* genera las hojas «respuestas» (una fila por estudiante, ítems vacíos si «No aplica», SysUse/InfoQual/IntQual/Overall) y «resumen». [e2e]
- CA8: es temporal: se cierra desde el panel y `csuq_survey.sql` termina con el bloque comentado para eliminar funciones y tablas; README con instalación, uso y eliminación, y aviso de que la traducción debe revisarla el tutor.
