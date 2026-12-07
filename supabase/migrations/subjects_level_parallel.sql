-- ============================================================
-- MIGRACIÓN: PAO, paralelo y matriculados de cada asignatura
-- Ejecutar DESPUÉS de schema.sql y ANTES de qr_dynamic.sql. Idempotente.
--
-- Varias asignaturas comparten nombre (p. ej. «Fundamentos de
-- Programación» en varios PAO y paralelos): la interfaz las identifica
-- como «Nombre · PAO n · Pm». Los tres campos son opcionales (null = no
-- se conoce).
-- ============================================================

alter table subjects add column if not exists level int;        -- PAO (nivel/semestre)
alter table subjects add column if not exists parallel text;    -- paralelo, p. ej. '1'
alter table subjects add column if not exists enrolled int;     -- estudiantes matriculados

do $$ begin
  alter table subjects add constraint subjects_enrolled_check check (enrolled >= 0);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table subjects add constraint subjects_level_check check (level >= 1);
exception when duplicate_object then null; end $$;
