# Registro de Laboratorios

Sistema de registro y monitoreo de uso de laboratorios — **ESPOCH · Facultad de Mecánica**.
Sucesor de [REGISTROS_ESTUDIANTES_LABS](https://github.com/MFelix9310/REGISTROS_ESTUDIANTES_LABS) (Django),
reconstruido con **arquitectura hexagonal**, **React + TypeScript** y **Supabase**.

## Stack

- **Frontend:** React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router 7 · lucide-react
- **Backend:** Supabase (PostgreSQL + API autogenerada + Realtime)
- **Exportación:** xlsx (Excel) · jsPDF + autotable (PDF)
- **Arquitectura:** Hexagonal (puertos y adaptadores)

## Dos vistas

| Vista | Ruta | Qué incluye |
|---|---|---|
| **Estudiante** (kiosko) | `/` | Registro rápido · Primera vez · Registrar otro laboratorio |
| **Login admin** | `/login` | Acceso con usuario y contraseña del administrador |
| **Administrador** | `/admin` (protegida) | Panel · Monitor en vivo · Consulta y reportes · Estudiantes · **Administración**: Períodos académicos, Laboratorios, Asignaturas, Docentes |

La vista de administración requiere iniciar sesión. Las credenciales no están
en texto plano en el código: se valida contra un hash SHA-256 y la sesión
persiste en el navegador hasta «Cerrar sesión». Todos los catálogos
(períodos, laboratorios, asignaturas, docentes y estudiantes) se pueden
**crear, editar y eliminar** desde la interfaz.

## Flujo de administración (el orden importa)

1. **Período académico**: crear (nombre + desde/hasta) y **activar**. Sin período
   activo no se permiten registros.
2. **Laboratorios**: los 4 de la facultad (Instrumentación y Control, Resistencia
   de Materiales, Metrología, Turbomaquinaria e Hidráulica) vienen precargados;
   se pueden agregar más y abrir/cerrar.
3. **Asignaturas**: nombre + carrera + laboratorio + horario (L–V, 07:00–18:00).
4. **Docentes**: nombres + asignatura(s) que dicta — la carrera se asigna
   automáticamente desde la asignatura.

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
npm run dev
```

La app **requiere Supabase**: sin las variables de entorno muestra la pantalla
de configuración. Sigue la sección «Conectar Supabase» antes del primer uso.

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

- Ejecuta [`supabase/schema.sql`](supabase/schema.sql) en tu proyecto de
  Supabase **antes** del primer despliegue.
- La `anon key` de Supabase es pública por diseño (va en el navegador); la
  seguridad real la dan las políticas RLS del esquema. Cuando actives roles
  de administrador con Supabase Auth, endurece esas políticas.

## Conectar Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. Abre **SQL Editor** y ejecuta el contenido de [`supabase/schema.sql`](supabase/schema.sql)
   (crea tablas, índices, políticas RLS, realtime y datos iniciales).
3. Copia `.env.example` a `.env` y completa con los valores de
   **Project Settings → API**:

   ```
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu_anon_key
   ```

4. Reinicia `npm run dev`. El sidebar mostrará «Conectado a Supabase».

## Flujos de registro (vista estudiante)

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
