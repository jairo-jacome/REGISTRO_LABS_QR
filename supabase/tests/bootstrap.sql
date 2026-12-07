-- ============================================================
-- Simulación mínima del entorno de Supabase sobre un PostgreSQL local,
-- para ejecutar las pruebas SQL sin un proyecto real:
--   - roles anon / authenticated / service_role
--   - esquema auth con auth.uid() y auth.role() leyendo request.jwt.claims
--     (igual que Supabase/PostgREST)
--   - esquema extensions con pgcrypto
--   - privilegios por defecto de Supabase (GRANT ALL a anon/authenticated
--     en tablas y funciones nuevas de public: por eso las migraciones deben
--     revocar explícitamente)
--   - publicación supabase_realtime y un stub de pg_cron
--   - micro-framework de aserciones en el esquema tap
-- ============================================================

do $$ begin
  create role anon nologin;
exception when duplicate_object then null; end $$;
do $$ begin
  create role authenticated nologin;
exception when duplicate_object then null; end $$;
do $$ begin
  create role service_role nologin bypassrls;
exception when duplicate_object then null; end $$;

create schema if not exists auth;
create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'),
    '')::uuid
$$;
create or replace function auth.role() returns text
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

do $$ begin
  create publication supabase_realtime;
exception when duplicate_object then null; end $$;

-- Stub de pg_cron (la extensión real no está disponible localmente)
create schema if not exists cron;
create or replace function cron.schedule(job_name text, schedule text, command text)
returns bigint language sql as $$ select 1::bigint $$;
create or replace function cron.unschedule(job_name text)
returns boolean language sql as $$ select true $$;

-- ---------- Micro-framework de aserciones ----------
create schema if not exists tap;
create table if not exists tap.results (
  id serial primary key,
  ok boolean not null,
  name text not null,
  info text
);
grant usage on schema tap to anon, authenticated;
grant select, insert on tap.results to anon, authenticated;
grant usage on sequence tap.results_id_seq to anon, authenticated;

create or replace function tap.ok(p_ok boolean, p_name text, p_info text default null)
returns void language plpgsql as $$
begin
  insert into tap.results (ok, name, info) values (coalesce(p_ok, false), p_name, p_info);
  if coalesce(p_ok, false) then
    raise notice 'ok - %', p_name;
  else
    raise warning 'NOT OK - % %', p_name, coalesce('(' || p_info || ')', '');
  end if;
end $$;

create or replace function tap.eq(p_got text, p_expected text, p_name text)
returns void language plpgsql as $$
begin
  perform tap.ok(p_got is not distinct from p_expected, p_name,
                 format('obtenido=%s esperado=%s', coalesce(p_got, 'NULL'), coalesce(p_expected, 'NULL')));
end $$;

-- La sentencia debe fallar por falta de privilegios (42501)
create or replace function tap.denied(p_sql text, p_name text)
returns void language plpgsql as $$
begin
  execute p_sql;
  perform tap.ok(false, p_name, 'la sentencia se ejecutó, se esperaba permiso denegado');
exception
  when insufficient_privilege then perform tap.ok(true, p_name);
  when others then perform tap.ok(false, p_name, sqlstate || ' ' || sqlerrm);
end $$;

-- La sentencia debe ejecutarse sin error
create or replace function tap.lives(p_sql text, p_name text)
returns void language plpgsql as $$
begin
  execute p_sql;
  perform tap.ok(true, p_name);
exception when others then
  perform tap.ok(false, p_name, sqlstate || ' ' || sqlerrm);
end $$;

-- La sentencia debe fallar con el mensaje indicado
create or replace function tap.throws(p_sql text, p_message text, p_name text)
returns void language plpgsql as $$
begin
  execute p_sql;
  perform tap.ok(false, p_name, 'no lanzó error');
exception when others then
  perform tap.ok(sqlerrm = p_message, p_name, 'mensaje=' || sqlerrm);
end $$;

-- La sentencia debe fallar con el SQLSTATE indicado (p. ej. 23514 check_violation)
create or replace function tap.fails(p_sql text, p_sqlstate text, p_name text)
returns void language plpgsql as $$
begin
  execute p_sql;
  perform tap.ok(false, p_name, 'no lanzó error');
exception when others then
  perform tap.ok(sqlstate = p_sqlstate, p_name, 'sqlstate=' || sqlstate || ' ' || sqlerrm);
end $$;

grant execute on all functions in schema tap to anon, authenticated;
