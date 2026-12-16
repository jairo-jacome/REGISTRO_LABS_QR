#!/usr/bin/env bash
# ============================================================
# Pruebas SQL contra un PostgreSQL LOCAL (nunca contra Supabase).
#
#   supabase/tests/run.sh            # crea/usa un clúster en $PGDATA_DIR
#
# Variables:
#   PGDATA_DIR  directorio del clúster temporal (por defecto /tmp/pgqr)
#   PGPORT      puerto (por defecto 54329)
#   PGBIN       binarios de PostgreSQL (por defecto el más reciente en /usr/lib/postgresql)
#   PG_EXTERNAL=1  no gestionar el clúster: usar PGHOST/PGPORT/PGUSER ya configurados
#
# Ejecuta dos escenarios, cada uno en una base nueva:
#   1. migrations: schema.sql + migraciones en orden + semilla (dos veces)
#   2. installer : INSTALAR_TODO.sql ejecutado DOS veces (idempotencia)
# y sobre cada uno seed_tests.sql, qr_tests.sql, rls_tests.sql y csuq_tests.sql.
# ============================================================
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PGDATA_DIR="${PGDATA_DIR:-/tmp/pgqr}"
export PGPORT="${PGPORT:-54329}"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

as_postgres() {
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}

if [ "${PG_EXTERNAL:-0}" != "1" ]; then
  export PGHOST="$PGDATA_DIR"
  export PGUSER=postgres
  if [ ! -f "$PGDATA_DIR/PG_VERSION" ]; then
    mkdir -p "$PGDATA_DIR"
    [ "$(id -u)" = "0" ] && chown postgres:postgres "$PGDATA_DIR"
    as_postgres "$PGBIN/initdb" -D "$PGDATA_DIR" -U postgres --auth=trust -E UTF8 >/dev/null
  fi
  if ! as_postgres "$PGBIN/pg_ctl" -D "$PGDATA_DIR" status >/dev/null 2>&1; then
    as_postgres "$PGBIN/pg_ctl" -D "$PGDATA_DIR" -l "$PGDATA_DIR/server.log" \
      -o "-p $PGPORT -k $PGDATA_DIR -c listen_addresses=''" -w start >/dev/null
  fi
fi

PSQL=(psql -X -q -v ON_ERROR_STOP=1)

# pg_cron no existe en un PostgreSQL local: se quita su CREATE EXTENSION
# (bootstrap.sql define un stub del esquema cron).
strip_cron() { sed -E '/create extension if not exists pg_cron;/d' "$1" > "$2"; }

run_scenario() {
  local name="$1"; shift
  local db="qr_test_${name}"
  echo "=============================================="
  echo " Escenario: $name"
  echo "=============================================="
  dropdb --if-exists "$db" 2>/dev/null
  createdb "$db"
  "${PSQL[@]}" -d "$db" -f "$HERE/bootstrap.sql" >/dev/null 2>&1
  for f in "$@"; do
    strip_cron "$f" "$WORK/$(basename "$f")"
    "${PSQL[@]}" -d "$db" -f "$WORK/$(basename "$f")" >/dev/null 2>"$WORK/err.log" || {
      cat "$WORK/err.log"; echo "✗ falló al cargar $f"; exit 1; }
  done
  "${PSQL[@]}" -d "$db" -o /dev/null -f "$HERE/seed_tests.sql" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|WARNING):  /  /'
  "${PSQL[@]}" -d "$db" -o /dev/null -f "$HERE/qr_tests.sql" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|WARNING):  /  /'
  "${PSQL[@]}" -d "$db" -o /dev/null -f "$HERE/rls_tests.sql" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|WARNING):  /  /'
  "${PSQL[@]}" -d "$db" -o /dev/null -f "$HERE/csuq_tests.sql" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|WARNING):  /  /'
  local total failed
  total=$("${PSQL[@]}" -d "$db" -tAc "select count(*) from tap.results")
  failed=$("${PSQL[@]}" -d "$db" -tAc "select count(*) from tap.results where not ok")
  echo "-- $name: $((total - failed))/$total aserciones correctas"
  if [ "$failed" != "0" ]; then
    "${PSQL[@]}" -d "$db" -tAc "select '   FALLÓ: ' || name || coalesce(' (' || info || ')', '') from tap.results where not ok"
    FAILED=$((FAILED + failed))
  fi
  TOTAL=$((TOTAL + total))
}

# INSTALAR_TODO.sql debe contener copia literal de migraciones y semillas
node "$ROOT/scripts/sync-instalar-todo.mjs" --check

TOTAL=0
FAILED=0
M="$ROOT/supabase/migrations"
run_scenario migrations \
  "$ROOT/supabase/schema.sql" \
  "$M/class_notes.sql" \
  "$M/auto_checkout.sql" \
  "$M/subjects_level_parallel.sql" \
  "$M/qr_dynamic.sql" \
  "$M/rls_hardening.sql" \
  "$M/csuq_survey.sql" \
  "$M/csuq_survey.sql" \
  "$ROOT/supabase/seeds/catalogo_computo.sql" \
  "$ROOT/supabase/seeds/catalogo_computo.sql"
run_scenario installer \
  "$ROOT/supabase/INSTALAR_TODO.sql" \
  "$ROOT/supabase/INSTALAR_TODO.sql"

echo "=============================================="
if [ "$FAILED" != "0" ]; then
  echo "✗ $FAILED de $TOTAL aserciones fallaron"
  exit 1
fi
echo "✓ $TOTAL aserciones SQL correctas (2 escenarios)"
