#!/usr/bin/env bash
# RecruitFlow AI - local no-infra startup.
# Designed for Kafka/Redis, implemented locally with a DB outbox + in-process
# async handlers and in-memory/Caffeine cache + rate limiting. This script
# starts NO Kafka, Redis, Ollama, Docker or pgvector - only portable
# PostgreSQL + the Spring Boot services. See LOCAL_RUN.md and
# docs/interview-system-design.md.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$PWD"

# Optional local env (GEMINI_API_KEY etc.) - never commit .env
if [ -f .env ]; then set -a; . ./.env; set +a; fi

export SPRING_PROFILES_ACTIVE="${SPRING_PROFILES_ACTIVE:-local}"
export DB_URL="${DB_URL:-jdbc:postgresql://localhost:55432/recruitflow_local?sslmode=disable}"
export DB_USERNAME="${DB_USERNAME:-recruitflow}"
export DB_PASSWORD="${DB_PASSWORD:-recruitflow}"
export GEMINI_MODEL="${GEMINI_MODEL:-gemini-2.0-flash}"
# Local services must not route through any corporate/sandbox HTTP proxy.
export NO_PROXY="${NO_PROXY:-localhost,127.0.0.1}"
export no_proxy="$NO_PROXY"
# JVMs must talk to localhost services/DB directly, never via an egress proxy.
unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY all_proxy
# Sandbox loopback workaround (no-op on a normal laptop): some sandboxes mangle
# Java loopback TCP; if the e2e shim is present, route loopback via unix-socket
# proxies exactly as the Suvai local stack does.
SHIM=""
if [ "${RF_SHIM:-1}" = "1" ] && [ -f "$HOME/workspace/tools/e2e/shim.so" ] && [ -f "$HOME/workspace/tools/e2e/proxy.py" ]; then
  SHIM="$HOME/workspace/tools/e2e/shim.so"
  # Stale socket files survive a dead proxy; check the process, not the socket.
  if ! pgrep -f "e2e/proxy.py 55432" >/dev/null 2>&1; then
    setsid nohup python3 "$HOME/workspace/tools/e2e/proxy.py" 55432 9080 9081 9082 9083 9084 9085 9086 9087 9761 9888 > /tmp/rf-proxy.log 2>&1 < /dev/null &
    sleep 2
  fi
  echo "Loopback shim active (sandbox): $SHIM"
fi

# --- toolchain detection (env first, then this workspace's portable tools) ---
if [ -z "${JAVA_HOME:-}" ]; then
  for d in "$HOME/workspace/tools/jdk-21.0.13.1+2" "$HOME"/workspace/tools/jdk-*; do
    [ -x "$d/bin/java" ] && JAVA_HOME="$d" && break
  done
fi
JAVA="${JAVA_HOME:+$JAVA_HOME/bin/}java"
command -v "$JAVA" >/dev/null || { echo "ERROR: Java 17+ not found. Set JAVA_HOME."; exit 1; }
"$JAVA" -version 2>&1 | head -1

MVN="${MVN:-}"
if [ -z "$MVN" ]; then
  for d in "$HOME/workspace/tools/apache-maven-3.9.9" "$HOME"/workspace/tools/apache-maven-*; do
    [ -x "$d/bin/mvn" ] && MVN="$d/bin/mvn" && break
  done
  MVN="${MVN:-mvn}"
fi

# --- build (skip when jars exist; BUILD=1 forces) ---
SERVICES="config-server eureka-server ai-service candidate-service matching-service job-service enrichment-service workflow-service notification-service api-gateway"
need_build="${BUILD:-0}"
for s in $SERVICES; do
  ls "$s"/target/"$s"-*.jar >/dev/null 2>&1 || need_build=1
done
if [ "$need_build" = "1" ]; then
  echo "Building (mvn -DskipTests package)..."
  # shellcheck disable=SC2086
  JAVA_HOME="${JAVA_HOME:-}" "$MVN" -B -ntp ${MVN_SETTINGS:+-s "$MVN_SETTINGS"} ${MVN_ARGS:-} -DskipTests package
fi

# --- portable PostgreSQL on 55432 ---
PG_PORT=55432
PG_DATA="${PG_DATA:-$ROOT/.local/postgres-data}"
PG_BIN="${PG_BIN:-}"
if [ -z "$PG_BIN" ]; then
  if [ -x "$HOME/workspace/tools/postgres/bin/pg_ctl" ]; then PG_BIN="$HOME/workspace/tools/postgres/bin";
  elif command -v pg_ctl >/dev/null; then PG_BIN="$(dirname "$(command -v pg_ctl)")"; fi
fi
[ -n "$PG_BIN" ] || { echo "ERROR: PostgreSQL binaries not found. Set PG_BIN to a portable Postgres bin/ dir (see LOCAL_RUN.md)."; exit 1; }
mkdir -p "$ROOT/.local" logs
# Postgres refuses to run as root; drop to nobody in that case (sandbox/CI).
# The nobody user usually cannot traverse a root-owned home, so stage a copy
# of the portable Postgres runtime + data dir under /tmp in that case.
PG_RUN=()
if [ "$(id -u)" = "0" ] && command -v runuser >/dev/null; then
  if ! runuser -u nobody -- test -x "$PG_BIN/initdb" 2>/dev/null; then
    PG_STAGE="${PG_STAGE:-/tmp/recruitflow-postgres-runtime}"
    if [ ! -x "$PG_STAGE/bin/initdb" ]; then
      echo "Staging portable PostgreSQL runtime to $PG_STAGE (root sandbox)..."
      rm -rf "$PG_STAGE"; cp -a "$(dirname "$PG_BIN")" "$PG_STAGE"
    fi
    PG_BIN="$PG_STAGE/bin"
    if [ "$PG_DATA" = "$ROOT/.local/postgres-data" ]; then PG_DATA=/tmp/recruitflow-postgres-data; fi
    mkdir -p "$PG_DATA"
    chown -R nobody:nogroup "$PG_STAGE" "$PG_DATA" 2>/dev/null || chown -R nobody "$PG_STAGE" "$PG_DATA"
  else
    chown -R nobody:nogroup "$ROOT/.local" 2>/dev/null || chown -R nobody "$ROOT/.local"
  fi
  PG_RUN=(runuser -u nobody -- env HOME=/tmp)
fi
if [ ! -f "$PG_DATA/PG_VERSION" ]; then
  echo "Initialising portable PostgreSQL in $PG_DATA ..."
  "${PG_RUN[@]}" "$PG_BIN/initdb" -D "$PG_DATA" -U "$DB_USERNAME" --auth=trust >/dev/null
fi
if ! "${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$PG_DATA" status >/dev/null 2>&1; then
  "${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$PG_DATA" -l "$PG_DATA/postgres.log" \
    -o "-p $PG_PORT -k /tmp -c listen_addresses=localhost" start
fi
for i in $(seq 1 30); do
  "${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$PG_DATA" status >/dev/null 2>&1 && break; sleep 1
done
# createdb is not in every portable bundle; use postgres single-user fallback via psql if present
if [ -x "$PG_BIN/createdb" ]; then
  "${PG_RUN[@]}" "$PG_BIN/createdb" -h localhost -p $PG_PORT -U "$DB_USERNAME" recruitflow_local 2>/dev/null || true
elif [ -x "$PG_BIN/psql" ]; then
  "${PG_RUN[@]}" "$PG_BIN/psql" -h localhost -p $PG_PORT -U "$DB_USERNAME" -d postgres -tc \
    "SELECT 1 FROM pg_database WHERE datname='recruitflow_local'" | grep -q 1 || \
  "${PG_RUN[@]}" "$PG_BIN/psql" -h localhost -p $PG_PORT -U "$DB_USERNAME" -d postgres -c "CREATE DATABASE recruitflow_local"
else
  # Trimmed portable bundles may ship only initdb/pg_ctl/postgres (no
  # createdb/psql): create the DB over JDBC with the driver Maven already fetched.
  PG_JAR="$(ls "$HOME"/workspace/tools/m2-recruitflow/org/postgresql/postgresql/*/postgresql-*.jar "$HOME"/.m2/repository/org/postgresql/postgresql/*/postgresql-*.jar 2>/dev/null | head -1)"
  if [ -n "$PG_JAR" ]; then
    cat > /tmp/CreateRfDb.java <<'JAVA'
import java.sql.*;
public class CreateRfDb { public static void main(String[] a) throws Exception {
  String url = "jdbc:postgresql://localhost:" + a[0] + "/postgres?sslmode=disable";
  try (Connection c = DriverManager.getConnection(url, a[1], a[2])) {
    var rs = c.createStatement().executeQuery("SELECT 1 FROM pg_database WHERE datname='recruitflow_local'");
    if (!rs.next()) { c.createStatement().execute("CREATE DATABASE recruitflow_local"); System.out.println("created recruitflow_local"); }
  }
}}
JAVA
    LD_PRELOAD="${SHIM:-}" "$JAVA" -cp "$PG_JAR" /tmp/CreateRfDb.java "$PG_PORT" "$DB_USERNAME" "$DB_PASSWORD" || true
  fi
fi
echo "PostgreSQL ready on localhost:$PG_PORT (db=recruitflow_local)"

# --- services ---
start_svc() {
  local name="$1" port="$2"
  local jar
  jar="$(ls "$name"/target/"$name"-*.jar | grep -v original | head -1)"
  if [ -f "logs/$name.pid" ] && kill -0 "$(cat "logs/$name.pid")" 2>/dev/null; then
    echo "$name already running (pid $(cat "logs/$name.pid"))"; return
  fi
  echo "Starting $name on $port ..."
  local eureka_client="${EUREKA_CLIENT_ENABLED:-false}"
  # The Eureka server itself must keep its client autoconfiguration, otherwise
  # EurekaServerAutoConfiguration fails for a missing ApplicationInfoManager bean.
  [ "$name" = "eureka-server" ] && eureka_client=true
  LD_PRELOAD="${SHIM:-}" EUREKA_CLIENT_ENABLED="$eureka_client" nohup "$JAVA" -Xms32m -Xmx"${JAVA_XMX:-128m}" -XX:+UseSerialGC -XX:MaxMetaspaceSize=96m -XX:ReservedCodeCacheSize=32m -XX:TieredStopAtLevel=1 -Dreactor.netty.native=false -jar "$jar" ${3:-} > "logs/$name.log" 2>&1 &
  echo $! > "logs/$name.pid"
}
wait_health() {
  local name="$1" port="$2"
  for i in $(seq 1 150); do
    if curl -s --noproxy '*' "http://localhost:$port/actuator/health" 2>/dev/null | grep -q '"status":"UP"'; then
      echo "$name UP (http://localhost:$port)"; return 0
    fi
    sleep 2
  done
  echo "ERROR: $name did not become healthy; see logs/$name.log"; tail -n 30 "logs/$name.log" || true; return 1
}

# Config/Eureka have no actuator - any HTTP response means the server is up.
wait_http() {
  local name="$1" port="$2"
  for i in $(seq 1 60); do
    code="$(curl -s --noproxy '*' -m 2 -o /dev/null -w '%{http_code}' "http://localhost:$port/" 2>/dev/null || true)"
    code="${code:-000}"
    if [ "$code" != "000" ]; then echo "$name UP (http://localhost:$port, http=$code)"; return 0; fi
    sleep 2
  done
  echo "WARN: $name not responding on $port; see logs/$name.log"; return 1
}
start_svc config-server 9888 "--spring.profiles.active=native,local";  wait_http config-server 9888 || true
start_svc eureka-server 9761;  wait_http eureka-server 9761 || true
# Sequential start+wait: parallel JVM startup thrashes small dev machines.
for pair in "ai-service 9081" "candidate-service 9082" "matching-service 9083" "job-service 9084" \
            "enrichment-service 9085" "workflow-service 9086" "notification-service 9087"; do
  start_svc $pair
  wait_health $pair || echo "WARN: continuing despite $pair health timeout"
done
start_svc api-gateway 9080; wait_health api-gateway 9080 || \
  curl -s --noproxy '*' -o /dev/null -w "gateway http=%{http_code}\n" http://localhost:9080/auth/login || true

# --- seed admin (bootstrap), candidates, sample job ---
if [ "${SEED_LOCAL:-1}" = "1" ]; then
  echo "Seeding (admin bootstrap + candidates + sample job if none)..."
  TOKEN="$(curl -s --noproxy '*' -X POST http://localhost:9080/auth/login -H 'Content-Type: application/json' \
    -d '{"email":"admin@recruitflow.test","password":"ChangeMe123!"}' | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')"
  if [ -n "$TOKEN" ]; then
    curl -s --noproxy '*' -X POST http://localhost:9080/candidates/seed -H "Authorization: Bearer $TOKEN"; echo
    JOBS="$(curl -s --noproxy '*' http://localhost:9080/jobs -H "Authorization: Bearer $TOKEN")"
    case "$JOBS" in
      *'"totalElements":0'*|*'"content":[]'*)
        curl -s --noproxy '*' -X POST http://localhost:9080/jobs -H "Authorization: Bearer $TOKEN" \
          -H 'Content-Type: application/json' \
          -d '{"rawJd":"Senior Java Backend Engineer\nWe need a Senior Java engineer with Spring Boot, Microservices, PostgreSQL, Kafka and Redis experience. 4+ years of experience building REST APIs. Location: Chennai. Skills: Java, Spring Boot, PostgreSQL, Docker, AWS.","candidateThreshold":3}'
        echo ;;
      *) echo "Jobs already present - sample job not seeded." ;;
    esac
  else
    echo "WARN: admin login failed during seed; check logs/workflow-service.log"
  fi
fi

cat <<EOF

RecruitFlow AI local stack is up (no Kafka/Redis/Ollama/Docker/pgvector):
  Gateway      http://localhost:9080   (login: POST /auth/login)
  AI           http://localhost:9081   Candidate  http://localhost:9082
  Matching     http://localhost:9083   Job        http://localhost:9084
  Enrichment   http://localhost:9085   Workflow   http://localhost:9086
  Notification http://localhost:9087   Eureka     http://localhost:9761
  Config       http://localhost:9888   Postgres   localhost:55432/recruitflow_local
  Admin: admin@recruitflow.test / ChangeMe123!
  Gemini: $( [ -n "${GEMINI_API_KEY:-}" ] && echo "enabled (model $GEMINI_MODEL)" || echo "no GEMINI_API_KEY - deterministic fallback" )
Logs: logs/*.log   Stop: ./stop-local.sh
EOF
