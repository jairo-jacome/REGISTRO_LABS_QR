# Registro de Laboratorios

Sistema de registro y monitoreo de uso de laboratorios — **ESPOCH · Facultad de Mecánica**.
Sucesor de [REGISTROS_ESTUDIANTES_LABS](https://github.com/MFelix9310/REGISTROS_ESTUDIANTES_LABS) (Django),
reconstruido con **arquitectura hexagonal**, **React + TypeScript** y **Supabase**.

## Stack

- **Frontend:** React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router 7 · lucide-react
- **Backend:** Supabase (PostgreSQL + API autogenerada + Realtime)
- **Exportación:** xlsx (Excel) · jsPDF + autotable (PDF)
- **Arquitectura:** Hexagonal (puertos y adaptadores)

## Vistas

| Vista | Ruta | Qué incluye |
|---|---|---|
| **Portada pública** | `/` | «Escanea el código QR del laboratorio» |
| **Escaneo (teléfono)** | `/r?t=<token>` | Código de estudiante (y datos la primera vez) → resultado |
| **Login** | `/login` | Correo + contraseña de Supabase Auth (técnicos y docentes) |
| **Administración** | `/admin` (protegida) | Panel · Monitor en vivo · **Sesiones QR** · **Registro asistido** · Calendario · Consulta y reportes · **Indicadores QR** · Estudiantes · Períodos, Laboratorios, Asignaturas, Docentes |

El inicio de sesión lo valida **Supabase Auth en el servidor**; el bundle ya
no contiene ningún hash de credenciales. El antiguo kiosko de digitación
quedó dentro del área autenticada como **Registro asistido** (para
estudiantes sin teléfono).

## Flujo de administración (el orden importa)

1. **Período académico**: crear (nombre + desde/hasta) y **activar**. Sin período
   activo no se permiten registros. La semilla crea «Septiembre 2026 - Febrero
   2027» (2026-09-01 a 2027-02-28) activo si no hay otro activo.
2. **Laboratorios**: vienen precargados los **6 laboratorios de cómputo**
   (ver «Catálogo precargado»); se pueden agregar más, editar la capacidad y
   abrir/cerrar.
3. **Asignaturas**: nombre + carrera + laboratorio + horario (L–V,
   **07:00–20:00**) y, opcionalmente, **PAO**, **paralelo** y **matriculados**.
   Como varias asignaturas comparten nombre, la aplicación las muestra siempre
   como «Nombre · PAO n · Pm» (p. ej. «Fundamentos de Programación · PAO 1 ·
   P1»); si falta el PAO o el paralelo, se omite esa parte.
4. **Docentes**: nombres + asignatura(s) que dicta — la carrera se asigna
   automáticamente desde la asignatura.

## Catálogo precargado (laboratorios de cómputo)

[`supabase/seeds/catalogo_computo.sql`](supabase/seeds/catalogo_computo.sql)
(incluida en `INSTALAR_TODO.sql`) siembra el catálogo transcrito del Excel del
usuario ([`catalogo_computo.json`](supabase/seeds/catalogo_computo.json)):

| Código | Laboratorio | Carrera supuesta | Asignaturas |
|---|---|---|---|
| LC-MI | Laboratorio de Cómputo de Mantenimiento Industrial | Mantenimiento Industrial | 5 |
| LC-IND1 | Laboratorio de Cómputo de Industrial 1 | Industrial | 1 |
| LC-IND2 | Laboratorio de Cómputo de Industrial 2 | Industrial | 2 |
| LC-MEC1 | Laboratorio de Cómputo de Mecánica 1 | Mecánica | 7 |
| LC-MEC2 | Laboratorio de Cómputo de Mecánica 2 | Mecánica | 8 |
| LC-AUT | Laboratorio de Cómputo de Automotriz | Automotriz | 5 |

28 asignaturas, 17 docentes (2 sin asignatura), 656 matriculados en total. Los
4 laboratorios antiguos (LAB-IC, LAB-RM, LAB-MET, LAB-TH) ya no se siembran.
La semilla es idempotente: re-ejecutarla no duplica filas ni pisa lo editado
desde la aplicación.

Supuestos pendientes de confirmar:

- **Capacidad** de cada laboratorio: **45, provisional**. Para cambiarla:
  *Administración → Laboratorios → editar*, o en el SQL Editor
  `update laboratories set capacity = 40 where code = 'LC-MEC2';`. La regla de
  cupo del registro usa este valor.
- **Carrera** de cada asignatura = la carrera supuesta de su laboratorio (el
  Excel no la indica).
- **«Ingeniería de la Fiabilidad»** aparece dos veces (LC-MI y LC-IND2, mismo
  docente, horario y 20 estudiantes) y en LC-MI choca con «Dibujo Asistido por
  Computadora»: se sembró **solo en LC-IND2**.
- «Vibraciones Mecánicas», «Metodología de la Investigación» y «Estructuras
  Metálicas» no tienen horario: se siembran con horario vacío y no pueden abrir
  sesión QR hasta asignarles uno. «Mecanismos» tenía una franja «lunes 07H00»
  sin hora de fin que no se cargó; «Diseño Automotriz P2» tenía «15H00 a
  178H00» y se tomó 17:00.
- La ventana de horario se amplió a **07:00–20:00** porque «Programación · PAO
  2 · P1» termina a las 19:00.

Para modificar el catálogo: edita el JSON y ejecuta `npm run sql:catalogo`
(regenera la semilla, el catálogo del modo demo con docentes ficticios y
`INSTALAR_TODO.sql`).

## Consulta y reportes

Filtros en cascada: eliges **período + docente** y la asignatura, carrera y
laboratorio se llenan solos (si el docente tiene una sola materia). Exporta el
**Registro de Asistencia** en **PDF y Excel** con el formato institucional:
encabezado ESPOCH/Facultad de Mecánica, metadatos (carrera, asignatura, docente,
laboratorio, período, fechas), tabla No./Nombres/Apellidos/Código/Check (✓) y
firma del Técnico Responsable del Laboratorio.

## Arquitectura hexagonal

```
src/
├── domain/            # Núcleo: entidades y reglas de negocio puras.
│   ├── student.ts     #   Sin imports de React, Supabase ni de nada externo.
│   ├── laboratory.ts
│   ├── usageRecord.ts
│   ├── studentCode.ts #   Value object: código de estudiante normalizado
│   └── errors.ts      #   Errores de dominio con códigos
│
├── application/       # Casos de uso + PUERTOS (interfaces).
│   ├── ports.ts       #   StudentRepository, UsageRecordRepository, SessionEvents…
│   ├── use-cases/     #   quickCheckIn, registerFirstTime, registerAdditionalLab,
│   │                  #   checkOut, getMonitorData, getDashboardStats, getSessionsReport
│   └── index.ts       #   createApplication(ports) → todos los casos de uso
│
├── infrastructure/    # ADAPTADORES de salida (implementan los puertos).
│   ├── supabase/      #   Adaptador real: PostgreSQL + Realtime
│   └── container.ts   #   Composition root: construye la app con Supabase
│
└── ui/                # ADAPTADOR de entrada: React (layouts, páginas, auth, hooks).
```

La regla de dependencias apunta siempre hacia adentro:
`ui → application → domain` e `infrastructure → application → domain`.
La aplicación nunca importa infraestructura; solo conoce los puertos.

## Ejecución

```bash
npm install
npm run dev          # con Supabase (.env)
npm run dev:demo     # MODO DEMO: sin Supabase, datos en el navegador
npm test             # pruebas unitarias y de casos de uso (Vitest)
npm run check:arch   # regla de dependencias de la arquitectura hexagonal
supabase/tests/run.sh   # pruebas SQL en un PostgreSQL local
npm run e2e:demo     # extremo a extremo con Playwright en modo demo
```

Sin variables de Supabase (y sin modo demo) la app muestra la pantalla de
configuración. Detalle de comandos y resultados: [docs/VERIFICACION.md](docs/VERIFICACION.md).

## Despliegue gratuito

El proyecto ya incluye la configuración para dos plataformas gratuitas
([`netlify.toml`](netlify.toml) y [`vercel.json`](vercel.json)). En ambas el
plan gratuito sobra para esta app, y Supabase también tiene plan gratuito.

### Opción A — Netlify

1. Sube el proyecto a un repositorio de GitHub.
2. En [app.netlify.com](https://app.netlify.com) → **Add new site → Import an
   existing project** → elige el repositorio. Netlify detecta `netlify.toml`
   automáticamente (build `npm run build`, carpeta `dist`).
3. En **Site configuration → Environment variables** agrega:
   - `VITE_SUPABASE_URL` = `https://tu-proyecto.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = tu anon key
4. **Deploy**. Sin esas variables el sitio mostrará la pantalla de
   configuración pendiente; con ellas queda conectado a tu base real.

> Alternativa sin GitHub: `npm run build` y arrastra la carpeta `dist` a
> [app.netlify.com/drop](https://app.netlify.com/drop) (en ese caso las
> variables deben existir en tu `.env` local al momento de hacer el build).

### Opción B — Vercel

1. Mismo repositorio de GitHub.
2. En [vercel.com](https://vercel.com) → **Add New → Project** → importa el
   repositorio (detecta Vite y `vercel.json` solos).
3. Agrega las mismas dos variables de entorno y despliega.

### Importante para producción

- Ejecuta [`supabase/INSTALAR_TODO.sql`](supabase/INSTALAR_TODO.sql) en tu
  proyecto de Supabase **antes** del primer despliegue.
- La `anon key` de Supabase es pública por diseño (va en el navegador); la
  seguridad real la dan las políticas RLS y los privilegios del esquema
  (ver «Seguridad» más abajo).

## Conectar Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. Abre **SQL Editor** y ejecuta el contenido de [`supabase/INSTALAR_TODO.sql`](supabase/INSTALAR_TODO.sql)
   (crea tablas, índices, políticas RLS, realtime, el módulo QR y datos iniciales).
3. Copia `.env.example` a `.env` y completa con los valores de
   **Project Settings → API**:

   ```
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu_anon_key
   ```

4. Reinicia `npm run dev`. El sidebar mostrará «Conectado a Supabase».

## Registro asistido (área autenticada, antiguo kiosko)

El estudiante solo elige **carrera + asignatura**: el **laboratorio y el docente
se autocompletan** desde la asignatura (igual que el sistema original).

- **Registro rápido**: código de estudiante + carrera + asignatura.
- **Primera vez**: código, nombres, apellidos + carrera + asignatura.
  Crea la ficha y registra el primer ingreso en una sola operación.
- **Registrar otro laboratorio**: código + nueva asignatura, para estudiantes
  que necesitan ocupar un laboratorio ADICIONAL mientras mantienen otra sesión
  activa. Queda guardado a su nombre como una sesión más.

## Reglas de negocio (dominio)

| Invariante | Dónde se aplica |
|---|---|
| Código de estudiante numérico de 4 a 6 dígitos | `domain/studentCode.ts` |
| Laboratorio y docente derivados de la asignatura | `application/use-cases/checkInStudent.ts` |
| Nunca dos sesiones activas en el MISMO laboratorio | `application/use-cases/checkInStudent.ts` + índice único parcial en BD |
| Registro rápido/primera vez no permiten segunda sesión (usar «Registrar otro laboratorio») | `application/use-cases/checkInStudent.ts` |
| Laboratorio activo y con cupo | `application/use-cases/checkInStudent.ts` |
| Salida posterior al ingreso | `check` constraint en BD |

## Administración

- **Panel**: estudiantes presentes ahora, registros del día, duración promedio y uso por laboratorio.
- **Monitor en vivo**: ocupación por laboratorio + sesiones activas con botón de salida.
  Actualizado por **Supabase Realtime** (sin polling).
- **Estudiantes**: directorio con búsqueda por código o nombre.
- **Laboratorios**: catálogo con disponibilidad en tiempo real.
- **Reportes**: filtro por fechas y laboratorio, exportables a **Excel (.xlsx)** y **PDF**.

## Código QR dinámico

Mecanismo anti-suplantación para el control de asistencia: el registro lo
hace el estudiante **desde su teléfono**, escaneando un QR que cambia cada
pocos segundos y que solo existe en la pantalla del laboratorio.

### Flujo

1. El técnico o docente (con sesión iniciada) abre en **Sesiones QR**
   (`/admin/qr`) una sesión para una asignatura que **tiene clase ahora**.
   Elige la rotación (10–120 s, 30 por defecto). La sesión se cierra a mano
   o, como máximo, al terminar la franja de clase.
2. La pantalla del laboratorio muestra un QR con la URL
   `https://<app>/r?t=<token>`, una cuenta regresiva hasta la próxima
   rotación y «registrados / matriculados» (si la asignatura informa sus
   matriculados).
3. El estudiante escanea, escribe su código (la primera vez también nombres,
   apellidos y carrera) y envía.
4. El servidor (`qr_check_in`) valida firma, sesión y ventana de tiempo,
   aplica las reglas de ingreso, inserta el registro con
   `checkin_method = 'qr'`, guarda el intento en `scan_attempts` y responde
   `{ok, code, ...}`. El teléfono muestra el resultado en español.

### Diseño del token

```
v1.<session_uuid>.<step>.<sig>
step = floor(epoch_seconds / rotation_seconds)
sig  = primeros 16 hex de HMAC-SHA256(secreto_de_sesión, session_uuid || '.' || step)
```

- El secreto son **32 bytes aleatorios por sesión** (`gen_random_bytes`),
  guardados solo en `qr_sessions.secret`. Ningún rol de la API puede leer
  esa columna; el navegador solo recibe tokens ya firmados
  (`qr_current_token`, solo para usuarios autenticados).
- Se acepta el paso actual **y el anterior** (gracia para quien escaneó
  justo antes de la rotación): un token vale entre 1 y 2 rotaciones. Un
  paso futuro se rechaza aunque esté bien firmado.
- La misma fórmula existe en TypeScript (`src/domain/qrToken.ts`, con
  Web Crypto) y en SQL (`qr_sign`, pgcrypto); un **vector dorado** común
  se verifica en `tests/domain/qrToken.test.ts` y `supabase/tests/qr_tests.sql`.
- Firma truncada a 64 bits: adivinarla por fuerza bruta en la ventana de
  validez no es práctico (y cada intento queda registrado).

### Reglas que aplica el servidor

Período activo · sesión abierta y dentro de su franja · clase no suspendida ·
laboratorio activo · cupo (con bloqueo de la fila del laboratorio para evitar
la carrera «leer cupo → insertar») · un solo registro por estudiante y sesión
QR (índice único) · una sola sesión activa por estudiante y laboratorio
(`unique_violation` → `duplicate`) · formato del código · creación del
estudiante nuevo **atómica** con el ingreso (si el ingreso falla, la ficha no
queda creada). Ningún resultado de negocio lanza excepción: siempre se
guarda el intento. En el flujo QR, a diferencia del registro rápido, **sí**
se permite que el estudiante esté activo en otro laboratorio (el escaneo
prueba presencia); nunca dos veces en el mismo.

### Modelo de amenazas: qué evita y qué NO evita

| Amenaza | ¿Lo evita? | Por qué |
|---|---|---|
| Registrar a un compañero ausente escribiendo su código desde casa (el viejo kiosko/URL) | **Sí** | Sin un token vigente firmado por el servidor no hay registro. |
| Guardar una foto del QR y usarla más tarde / otro día (*replay* diferido) | **Sí** | El token caduca en 1–2 rotaciones y la sesión al fin de la clase. |
| Reutilizar el mismo token para el mismo estudiante | **Sí** | `duplicate`: un registro por estudiante y sesión QR. |
| Fabricar o alterar un token | **Sí** | Sin el secreto de 32 bytes no se puede firmar; `invalid`. |
| **Reenviar por mensajería una foto/captura del QR dentro de la ventana** (10–60 s) a alguien fuera del aula | **No** | Quien la recibe a tiempo puede registrarse. Solo se reduce acortando la rotación. |
| **Escaneo remoto** (videollamada o cámara apuntando a la pantalla) | **No** | Igual que el anterior: el token es válido para quien lo vea a tiempo. |
| Un estudiante presente que registra a varios ausentes con sus códigos | **No** | El token no está ligado a la identidad del dispositivo ni de la persona. |
| Inundar `scan_attempts` con intentos basura (anon puede llamar `qr_check_in`) | Parcial | Cada intento se registra; no hay *rate limiting* en la BD. |

Para cerrar los huecos marcados **No** hace falta un **segundo factor**
(p. ej. geolocalización/red Wi-Fi del laboratorio, dispositivo vinculado al
estudiante con Supabase Auth, verificación visual del docente o conteo
contra el aforo). Los **Indicadores QR** (`/admin/indicadores-qr`) permiten
medir la efectividad: sesiones abiertas, intentos, % válidos, % rechazados
por causa (expirado, duplicado, inválido…), mediana de la edad del token al
escanear, rotación usada y **cobertura de asistencia por sesión** (registrados
con QR ÷ matriculados).

### Seguridad (RLS) tras esta versión

- `anon`: solo `SELECT` en carreras, asignaturas, laboratorios, períodos y
  notas de clase; ningún acceso a `students`, `usage_records`, `teachers`,
  `qr_sessions` ni `scan_attempts`. Su única escritura es `qr_check_in()`.
- `authenticated`: acceso completo a las tablas de negocio; `qr_sessions` y
  `scan_attempts` solo lectura (sin la columna `secret`).
- Funciones `SECURITY DEFINER` con `search_path` fijo; `EXECUTE` revocado de
  `PUBLIC`/`anon` y concedido por rol. Las funciones `*_at(p_now)` son
  internas (solo pruebas).

## Puesta en marcha de la copia

1. **Proyecto Supabase nuevo** (no reutilices el del sistema en producción).
2. **SQL Editor → New query →** pega y ejecuta
   [`supabase/INSTALAR_TODO.sql`](supabase/INSTALAR_TODO.sql). Es idempotente
   (se puede re-ejecutar) y equivale a `schema.sql` + `migrations/class_notes.sql`
   + `migrations/auto_checkout.sql` + `migrations/subjects_level_parallel.sql` +
   `migrations/qr_dynamic.sql` + `migrations/rls_hardening.sql` +
   `seeds/catalogo_computo.sql` (copias literales; `npm run sql:sync` las
   mantiene al día). Revisa luego la capacidad provisional de los laboratorios. Requiere las extensiones `pgcrypto` (viene
   activada en Supabase) y `pg_cron` (actívala en *Database → Extensions* si
   el script falla en esa línea).
3. **Usuario administrador:** *Authentication → Users → Add user* (correo +
   contraseña, marca *Auto confirm*). Cada técnico/docente es un usuario de
   Supabase Auth; se recomienda desactivar el registro público
   (*Authentication → Sign In / Providers → Allow new users to sign up*).
4. **Variables de entorno** (`.env` local o Netlify/Vercel):
   `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (*Project Settings → API*).
5. **Despliegue:** igual que antes (Netlify/Vercel, `npm run build`, carpeta
   `dist`; los archivos de configuración ya incluyen la redirección SPA, que
   también sirve para `/r`). La URL pública debe ser **https** (la cámara del
   teléfono abre la URL del QR).
6. **Modo demo (sin Supabase):** `npm run dev:demo` o `npm run build:demo`
   (`VITE_DEMO_MODE=true`). Usa adaptadores en memoria persistidos en el
   `localStorage` del navegador, con los mismos 6 laboratorios y 28
   asignaturas del catálogo (PAO, paralelos, matriculados y horarios reales)
   pero **docentes y estudiantes ficticios**; en cada laboratorio la primera
   asignatura con horario tiene clase a cualquier hora (truco de demo). Login: `admin@demo.local` / `demo1234`. Dos
   pestañas del mismo navegador comparten los datos (pantalla del QR + página
   de escaneo); un teléfono real **no** comparte datos con el modo demo. Usa
   `localhost` o https (Web Crypto no está disponible en http por IP).
