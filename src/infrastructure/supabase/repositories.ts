/**
 * Adaptadores Supabase: implementan los puertos de la aplicación
 * traduciendo entre las filas snake_case de PostgreSQL y las
 * entidades del dominio.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  CatalogRepository,
  ClassNoteRepository,
  LaboratoryRepository,
  NewClassNote,
  NewLaboratory,
  NewPeriod,
  NewStudent,
  NewSubject,
  NewTeacher,
  NewUsageRecord,
  PeriodRepository,
  Ports,
  SessionEvents,
  SessionFilter,
  SessionView,
  StudentRepository,
  UpdateLaboratory,
  UpdateSubject,
  UpdateTeacher,
  UsageRecordRepository,
} from '@/application/ports'
import { systemClock } from '@/application/ports'
import { supabaseQrGateway } from './qrGateway'
import { supabaseSurveyGateway } from './surveyGateway'
import { supabaseAuthGateway } from './authGateway'
import type { Student } from '@/domain/student'
import type { Laboratory } from '@/domain/laboratory'
import type { Subject } from '@/domain/catalog'
import { subjectLabel } from '@/domain/catalog'
import type { CheckinMethod, CheckoutSource, UsageRecord } from '@/domain/usageRecord'
import type { ScheduleSlot } from '@/domain/schedule'
import type { ClassNote, ClassNoteType } from '@/domain/classNote'

// ---------- mappers fila → entidad ----------

interface StudentRow {
  id: string
  student_code: string
  first_name: string
  last_name: string
  career_id: string | null
  created_at: string
}

function toStudent(row: StudentRow): Student {
  return {
    id: row.id,
    studentCode: row.student_code,
    firstName: row.first_name,
    lastName: row.last_name,
    careerId: row.career_id,
    createdAt: row.created_at,
  }
}

interface LabRow {
  id: string
  code: string
  name: string
  location: string | null
  capacity: number
  is_active: boolean
}

function toLaboratory(row: LabRow): Laboratory {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    location: row.location,
    capacity: row.capacity,
    isActive: row.is_active,
  }
}

interface SubjectRow {
  id: string
  name: string
  career_id: string | null
  laboratory_id: string | null
  teacher_id: string | null
  schedule: ScheduleSlot[] | null
  level?: number | null
  parallel?: string | null
  enrolled?: number | null
}

function toSubject(row: SubjectRow): Subject {
  return {
    id: row.id,
    name: row.name,
    careerId: row.career_id,
    laboratoryId: row.laboratory_id,
    teacherId: row.teacher_id,
    schedule: row.schedule ?? [],
    level: row.level ?? null,
    parallel: row.parallel ?? null,
    enrolled: row.enrolled ?? null,
  }
}

interface RecordRow {
  id: string
  student_id: string
  laboratory_id: string
  subject_id: string | null
  teacher_id: string | null
  period_id: string | null
  check_in_at: string
  check_out_at: string | null
  checkin_method?: CheckinMethod | null
  qr_session_id?: string | null
  checkout_source?: CheckoutSource | null
}

function toUsageRecord(row: RecordRow): UsageRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    laboratoryId: row.laboratory_id,
    subjectId: row.subject_id,
    teacherId: row.teacher_id,
    periodId: row.period_id,
    checkInAt: row.check_in_at,
    checkOutAt: row.check_out_at,
    checkinMethod: row.checkin_method ?? 'manual',
    qrSessionId: row.qr_session_id ?? null,
    checkoutSource: row.checkout_source ?? null,
  }
}

function fail(error: { message: string } | null): void {
  if (error) throw new Error(`Supabase: ${error.message}`)
}

// ---------- adaptadores ----------

function supabaseStudentRepository(sb: SupabaseClient): StudentRepository {
  return {
    async findByCode(studentCode) {
      const { data, error } = await sb
        .from('students')
        .select('*')
        .eq('student_code', studentCode)
        .maybeSingle()
      fail(error)
      return data ? toStudent(data as StudentRow) : null
    },
    async search(query) {
      const q = `%${query}%`
      const { data, error } = await sb
        .from('students')
        .select('*')
        .or(`student_code.ilike.${q},first_name.ilike.${q},last_name.ilike.${q}`)
        .order('last_name')
        .limit(50)
      fail(error)
      return (data as StudentRow[]).map(toStudent)
    },
    async list() {
      const { data, error } = await sb.from('students').select('*').order('last_name')
      fail(error)
      return (data as StudentRow[]).map(toStudent)
    },
    async count() {
      const { count, error } = await sb
        .from('students')
        .select('*', { count: 'exact', head: true })
      fail(error)
      return count ?? 0
    },
    async create(input: NewStudent) {
      const { data, error } = await sb
        .from('students')
        .insert({
          student_code: input.studentCode,
          first_name: input.firstName,
          last_name: input.lastName,
          career_id: input.careerId ?? null,
        })
        .select()
        .single()
      fail(error)
      return toStudent(data as StudentRow)
    },
    async delete(id) {
      const { error } = await sb.from('students').delete().eq('id', id)
      fail(error)
    },
  }
}

function supabaseLaboratoryRepository(sb: SupabaseClient): LaboratoryRepository {
  return {
    async list() {
      const { data, error } = await sb.from('laboratories').select('*').order('name')
      fail(error)
      return (data as LabRow[]).map(toLaboratory)
    },
    async findById(id) {
      const { data, error } = await sb.from('laboratories').select('*').eq('id', id).maybeSingle()
      fail(error)
      return data ? toLaboratory(data as LabRow) : null
    },
    async create(input: NewLaboratory) {
      const { data, error } = await sb
        .from('laboratories')
        .insert({
          code: input.code,
          name: input.name,
          location: input.location ?? null,
          capacity: input.capacity,
          is_active: true,
        })
        .select()
        .single()
      fail(error)
      return toLaboratory(data as LabRow)
    },
    async update(input: UpdateLaboratory) {
      const { data, error } = await sb
        .from('laboratories')
        .update({
          code: input.code,
          name: input.name,
          location: input.location ?? null,
          capacity: input.capacity,
        })
        .eq('id', input.id)
        .select()
        .single()
      fail(error)
      return toLaboratory(data as LabRow)
    },
    async setActive(id, isActive) {
      const { error } = await sb.from('laboratories').update({ is_active: isActive }).eq('id', id)
      fail(error)
    },
    async delete(id) {
      const { error } = await sb.from('laboratories').delete().eq('id', id)
      if (error?.code === '23503') {
        throw new Error(
          'No se puede eliminar el laboratorio porque tiene registros de uso asociados. Márcalo como cerrado en su lugar.',
        )
      }
      fail(error)
    },
  }
}

function supabaseCatalogRepository(sb: SupabaseClient): CatalogRepository {
  return {
    async listCareers() {
      const { data, error } = await sb.from('careers').select('id, name').order('name')
      fail(error)
      return data ?? []
    },
    async listSubjects() {
      const { data, error } = await sb.from('subjects').select('*').order('name')
      fail(error)
      return (data as SubjectRow[]).map(toSubject)
    },
    async listTeachers() {
      const { data, error } = await sb
        .from('teachers')
        .select('id, full_name, email')
        .order('full_name')
      fail(error)
      return (data ?? []).map((r) => ({ id: r.id, fullName: r.full_name, email: r.email }))
    },
    async findSubjectById(id) {
      const { data, error } = await sb.from('subjects').select('*').eq('id', id).maybeSingle()
      fail(error)
      return data ? toSubject(data as SubjectRow) : null
    },
    async createSubject(input: NewSubject) {
      const { data, error } = await sb
        .from('subjects')
        .insert({
          name: input.name,
          career_id: input.careerId,
          laboratory_id: input.laboratoryId,
          schedule: input.schedule,
          level: input.level ?? null,
          parallel: input.parallel?.trim() || null,
          enrolled: input.enrolled ?? null,
        })
        .select()
        .single()
      fail(error)
      return toSubject(data as SubjectRow)
    },
    async updateSubject(input: UpdateSubject) {
      const { data, error } = await sb
        .from('subjects')
        .update({
          name: input.name,
          career_id: input.careerId,
          laboratory_id: input.laboratoryId,
          schedule: input.schedule,
          level: input.level ?? null,
          parallel: input.parallel?.trim() || null,
          enrolled: input.enrolled ?? null,
        })
        .eq('id', input.id)
        .select()
        .single()
      fail(error)
      return toSubject(data as SubjectRow)
    },
    async createTeacher(input: NewTeacher) {
      const { data, error } = await sb
        .from('teachers')
        .insert({ full_name: input.fullName, email: input.email ?? null })
        .select()
        .single()
      fail(error)
      if (input.subjectIds.length > 0) {
        const { error: assignError } = await sb
          .from('subjects')
          .update({ teacher_id: data.id })
          .in('id', input.subjectIds)
        fail(assignError)
      }
      return { id: data.id, fullName: data.full_name, email: data.email }
    },
    async updateTeacher(input: UpdateTeacher) {
      const { data, error } = await sb
        .from('teachers')
        .update({ full_name: input.fullName, email: input.email ?? null })
        .eq('id', input.id)
        .select()
        .single()
      fail(error)
      // Quita las asignaturas que ya no dicta…
      const { error: clearError } = await sb
        .from('subjects')
        .update({ teacher_id: null })
        .eq('teacher_id', input.id)
      fail(clearError)
      // …y asigna la lista final (puede reasignar materias de otro docente)
      if (input.subjectIds.length > 0) {
        const { error: assignError } = await sb
          .from('subjects')
          .update({ teacher_id: input.id })
          .in('id', input.subjectIds)
        fail(assignError)
      }
      return { id: data.id, fullName: data.full_name, email: data.email }
    },
    async deleteSubject(id) {
      const { error } = await sb.from('subjects').delete().eq('id', id)
      fail(error)
    },
    async deleteTeacher(id) {
      const { error } = await sb.from('teachers').delete().eq('id', id)
      fail(error)
    },
  }
}

function supabasePeriodRepository(sb: SupabaseClient): PeriodRepository {
  return {
    async list() {
      const { data, error } = await sb
        .from('academic_periods')
        .select('*')
        .order('start_date', { ascending: false })
      fail(error)
      return (data ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        startDate: r.start_date,
        endDate: r.end_date,
        isActive: r.is_active,
      }))
    },
    async getActive() {
      const { data, error } = await sb
        .from('academic_periods')
        .select('*')
        .eq('is_active', true)
        .maybeSingle()
      fail(error)
      return data
        ? {
            id: data.id,
            name: data.name,
            startDate: data.start_date,
            endDate: data.end_date,
            isActive: data.is_active,
          }
        : null
    },
    async create(input: NewPeriod) {
      const { data, error } = await sb
        .from('academic_periods')
        .insert({
          name: input.name,
          start_date: input.startDate,
          end_date: input.endDate,
          is_active: false,
        })
        .select()
        .single()
      fail(error)
      return {
        id: data.id,
        name: data.name,
        startDate: data.start_date,
        endDate: data.end_date,
        isActive: data.is_active,
      }
    },
    async activate(id) {
      const { error: offError } = await sb
        .from('academic_periods')
        .update({ is_active: false })
        .neq('id', id)
      fail(offError)
      const { error: onError } = await sb
        .from('academic_periods')
        .update({ is_active: true })
        .eq('id', id)
      fail(onError)
    },
    async delete(id) {
      const { error } = await sb.from('academic_periods').delete().eq('id', id)
      fail(error)
    },
  }
}

const SESSION_SELECT = `
  id, check_in_at, check_out_at, laboratory_id, subject_id, period_id,
  checkin_method, checkout_source, qr_session_id,
  students ( id, student_code, first_name, last_name, careers ( name ) ),
  laboratories ( id, code, name ),
  subjects ( name, level, parallel ),
  teachers ( full_name )
`

interface SessionJoinRow extends RecordRow {
  students: (StudentRow & { careers: { name: string } | null }) | null
  laboratories: LabRow | null
  subjects: { name: string; level: number | null; parallel: string | null } | null
  teachers: { full_name: string } | null
}

function toSessionView(row: SessionJoinRow): SessionView {
  return {
    id: row.id,
    student: {
      id: row.students?.id ?? '',
      studentCode: row.students?.student_code ?? '',
      fullName: `${row.students?.first_name ?? ''} ${row.students?.last_name ?? ''}`.trim(),
      firstName: row.students?.first_name ?? '',
      lastName: row.students?.last_name ?? '',
      careerName: row.students?.careers?.name ?? null,
    },
    laboratory: {
      id: row.laboratories?.id ?? row.laboratory_id,
      code: row.laboratories?.code ?? '',
      name: row.laboratories?.name ?? '',
    },
    subjectId: row.subject_id,
    subjectName: row.subjects?.name ?? null,
    subjectLabel: row.subjects ? subjectLabel(row.subjects) : null,
    teacherName: row.teachers?.full_name ?? null,
    periodId: row.period_id,
    checkInAt: row.check_in_at,
    checkOutAt: row.check_out_at,
    checkinMethod: row.checkin_method ?? 'manual',
    checkoutSource: row.checkout_source ?? null,
  }
}

function supabaseUsageRecordRepository(sb: SupabaseClient): UsageRecordRepository {
  return {
    async findActiveByStudent(studentId) {
      const { data, error } = await sb
        .from('usage_records')
        .select('*')
        .eq('student_id', studentId)
        .is('check_out_at', null)
      fail(error)
      return (data as RecordRow[]).map(toUsageRecord)
    },
    async countActiveByLaboratory(laboratoryId) {
      const { count, error } = await sb
        .from('usage_records')
        .select('*', { count: 'exact', head: true })
        .eq('laboratory_id', laboratoryId)
        .is('check_out_at', null)
      fail(error)
      return count ?? 0
    },
    async listSubjectIdsByStudent(studentId) {
      const { data, error } = await sb
        .from('usage_records')
        .select('subject_id')
        .eq('student_id', studentId)
        .not('subject_id', 'is', null)
      fail(error)
      return [...new Set((data ?? []).map((r) => r.subject_id as string))]
    },
    async checkIn(input: NewUsageRecord) {
      const { data, error } = await sb
        .from('usage_records')
        .insert({
          student_id: input.studentId,
          laboratory_id: input.laboratoryId,
          subject_id: input.subjectId ?? null,
          teacher_id: input.teacherId ?? null,
          period_id: input.periodId ?? null,
          checkin_method: input.checkinMethod ?? 'manual',
          qr_session_id: input.qrSessionId ?? null,
        })
        .select()
        .single()
      fail(error)
      return toUsageRecord(data as RecordRow)
    },
    async checkOut(recordId, at, source) {
      const { error } = await sb
        .from('usage_records')
        .update({ check_out_at: at, checkout_source: source })
        .eq('id', recordId)
      fail(error)
    },
    async listSessions(filter: SessionFilter) {
      let query = sb
        .from('usage_records')
        .select(SESSION_SELECT)
        .order('check_in_at', { ascending: false })
        .limit(1000)
      if (filter.onlyActive) query = query.is('check_out_at', null)
      if (filter.from) query = query.gte('check_in_at', filter.from)
      if (filter.to) query = query.lte('check_in_at', filter.to)
      if (filter.laboratoryId) query = query.eq('laboratory_id', filter.laboratoryId)
      if (filter.subjectId) query = query.eq('subject_id', filter.subjectId)
      if (filter.teacherId) query = query.eq('teacher_id', filter.teacherId)
      if (filter.periodId) query = query.eq('period_id', filter.periodId)
      const { data, error } = await query
      fail(error)
      return (data as unknown as SessionJoinRow[]).map(toSessionView)
    },
  }
}

interface ClassNoteRow {
  id: string
  subject_id: string
  date: string
  type: ClassNoteType
  note: string
  created_at: string
}

function toClassNote(row: ClassNoteRow): ClassNote {
  return {
    id: row.id,
    subjectId: row.subject_id,
    date: row.date,
    type: row.type,
    note: row.note,
    createdAt: row.created_at,
  }
}

/** La tabla aún no existe: 42P01 (PostgreSQL) o PGRST205 (PostgREST schema cache). */
const isMissingTable = (error: { code?: string } | null) =>
  error?.code === '42P01' || error?.code === 'PGRST205'

function supabaseClassNoteRepository(sb: SupabaseClient): ClassNoteRepository {
  return {
    async listBetween(from, to) {
      const { data, error } = await sb
        .from('class_notes')
        .select('*')
        .gte('date', from)
        .lte('date', to)
        .order('created_at')
      // Si la tabla aún no existe (migración pendiente), el calendario
      // funciona sin notas en lugar de romperse.
      if (isMissingTable(error)) {
        console.warn('Tabla class_notes no existe aún: ejecuta la migración en Supabase.')
        return []
      }
      fail(error)
      return (data as ClassNoteRow[]).map(toClassNote)
    },
    async create(input: NewClassNote) {
      const { data, error } = await sb
        .from('class_notes')
        .insert({
          subject_id: input.subjectId,
          date: input.date,
          type: input.type,
          note: input.note,
        })
        .select()
        .single()
      if (isMissingTable(error)) {
        throw new Error(
          'Falta crear la tabla de notas: ejecuta supabase/migrations/class_notes.sql en el SQL Editor de Supabase.',
        )
      }
      fail(error)
      return toClassNote(data as ClassNoteRow)
    },
    async delete(id) {
      const { error } = await sb.from('class_notes').delete().eq('id', id)
      fail(error)
    },
  }
}

function supabaseSessionEvents(sb: SupabaseClient): SessionEvents {
  // Cada suscriptor necesita su propio canal: Supabase no permite
  // suscribirse dos veces al mismo nombre de canal en un cliente.
  let counter = 0
  return {
    subscribe(onChange) {
      counter += 1
      const channel = sb
        .channel(`usage-records-changes-${counter}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'usage_records' },
          () => onChange(),
        )
        .subscribe()
      return () => {
        void sb.removeChannel(channel)
      }
    },
  }
}

export function createSupabasePorts(sb: SupabaseClient): Ports {
  return {
    clock: systemClock,
    students: supabaseStudentRepository(sb),
    laboratories: supabaseLaboratoryRepository(sb),
    catalog: supabaseCatalogRepository(sb),
    periods: supabasePeriodRepository(sb),
    records: supabaseUsageRecordRepository(sb),
    classNotes: supabaseClassNoteRepository(sb),
    events: supabaseSessionEvents(sb),
    qr: supabaseQrGateway(sb),
    survey: supabaseSurveyGateway(sb),
    auth: supabaseAuthGateway(sb),
  }
}
