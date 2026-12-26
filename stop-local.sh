#!/usr/bin/env bash
# Stop services started by start-local.sh (and portable Postgres unless KEEP_PG=1).
set -uo pipefail
cd "$(dirname "$0")"
for pidfile in logs/*.pid; do
  [ -f "$pidfile" ] || continue
  pid="$(cat "$pidfile")"
  if kill -0 "$pid" 2>/dev/null; then
    echo "Stopping $(basename "$pidfile" .pid) (pid $pid)"
    kill "$pid" 2>/dev/null || true
  fi
  rm -f "$pidfile"
done
sleep 3
if [ "${KEEP_PG:-0}" != "1" ]; then
  PG_BIN="${PG_BIN:-}"
  if [ -z "$PG_BIN" ] && [ -x "$HOME/workspace/tools/postgres/bin/pg_ctl" ]; then PG_BIN="$HOME/workspace/tools/postgres/bin"; fi
  if [ -z "$PG_BIN" ] && command -v pg_ctl >/dev/null; then PG_BIN="$(dirname "$(command -v pg_ctl)")"; fi
  PG_DATA="${PG_DATA:-$PWD/.local/postgres-data}"
  # Root-sandbox staging (see start-local.sh)
  if [ "$(id -u)" = "0" ] && [ -f /tmp/recruitflow-postgres-data/PG_VERSION ]; then
    PG_DATA=/tmp/recruitflow-postgres-data
    [ -x /tmp/recruitflow-postgres-runtime/bin/pg_ctl ] && PG_BIN=/tmp/recruitflow-postgres-runtime/bin
  fi
  if [ -n "$PG_BIN" ] && [ -f "$PG_DATA/PG_VERSION" ]; then
    if [ "$(id -u)" = "0" ] && command -v runuser >/dev/null; then
      runuser -u nobody -- env HOME=/tmp "$PG_BIN/pg_ctl" -D "$PG_DATA" stop -m fast || true
    else
      "$PG_BIN/pg_ctl" -D "$PG_DATA" stop -m fast || true
    fi
  fi
fi
echo "Stopped."
