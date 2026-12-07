-- ============================================================
-- MIGRACIÓN: Cierre automático de sesiones al terminar la clase
-- Ejecutar en: Supabase Dashboard → SQL Editor → New query
--
-- Crea una función que cierra las sesiones activas cuya franja de
-- horario ya terminó (usando la hora de fin como hora de salida) y
-- la programa con pg_cron cada 5 minutos. Así el monitor y el panel
-- se limpian solos aunque nadie tenga la aplicación abierta.
-- ============================================================

create extension if not exists pg_cron;

create or replace function public.close_expired_sessions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  closed integer;
begin
  with candidates as (
    select distinct on (r.id)
      r.id,
      -- fin de la franja en hora local de Ecuador, convertido a timestamptz
      (
        ((r.check_in_at at time zone 'America/Guayaquil')::date
          + (s.slot ->> 'endTime')::time)
        at time zone 'America/Guayaquil'
      ) as end_ts
    from usage_records r
    join subjects subj on subj.id = r.subject_id
    cross join lateral jsonb_array_elements(subj.schedule) as s(slot)
    where r.check_out_at is null
      and (s.slot ->> 'day')::int
          = extract(isodow from (r.check_in_at at time zone 'America/Guayaquil'))::int
    order by r.id, end_ts desc
  )
  update usage_records r
  set check_out_at = c.end_ts
  from candidates c
  where r.id = c.id
    and now() > c.end_ts;

  get diagnostics closed = row_count;
  return closed;
end;
$$;

-- Reprograma la tarea si ya existía
do $$
begin
  perform cron.unschedule('cerrar-sesiones-vencidas');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'cerrar-sesiones-vencidas',
  '*/5 * * * *',
  $$select public.close_expired_sessions()$$
);
