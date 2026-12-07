-- ============================================================
-- MIGRACIÓN: Notas de clase del calendario
-- (suspensiones de clase y anotaciones por fecha)
-- Ejecutar en: Supabase Dashboard → SQL Editor → New query
-- ============================================================

create table if not exists class_notes (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id) on delete cascade,
  date date not null,
  type text not null check (type in ('cancelled', 'note')),
  note text not null default '',
  created_at timestamptz not null default now()
);

-- Una sola suspensión por asignatura y fecha (notas informativas sí pueden ser varias)
create unique index if not exists uniq_cancelled_per_subject_date
  on class_notes (subject_id, date) where type = 'cancelled';

create index if not exists idx_class_notes_date on class_notes (date);

alter table class_notes enable row level security;
create policy "notas acceso publico" on class_notes for all using (true) with check (true);
