#!/usr/bin/env bash
# Starts the full RecruitFlow AI backend as native processes, in the order the build
# plan requires: Config Server -> Eureka -> core services -> API Gateway. Every service
# fetches its config from Config Server and registers with Eureka on boot (Phase 9), so
# those two must be reachable before anything else starts; the eight core services can
# then start together since they resolve each other dynamically instead of needing a
# strict boot order among themselves.
#
# Does NOT start infra (Postgres/Redis/Kafka/Ollama) - those are native installs per
# Phase 0, managed outside this script. It only checks they're reachable and fails fast
# with a clear message if not, rather than half-starting the stack against a missing DB.
#
# Usage: ./start-all.sh          (from repo root)
# Logs land in ./logs/<service>-stdout.log / -stderr.log. Stop everything with ./stop-all.sh.

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
mkdir -p logs

CONFIG_SERVER_PORT=9888
EUREKA_PORT=9761
GATEWAY_PORT=9080

CORE_SERVICES=(ai-service candidate-service matching-service job-service enrichment-service workflow-service notification-service)

port_open() {
  (echo > "/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1
}

check_infra() {
  local name=$1 port=$2
  if ! port_open "$port"; then
    echo "ERROR: $name is not reachable on port $port." >&2
    echo "Start native infra first (Phase 0): PostgreSQL, Redis, Kafka (KRaft), Ollama." >&2
    exit 1
  fi
  echo "  $name (port $port): up"
}

start_module() {
  local module=$1
  echo "Starting $module ..."
  (cd "$module" && nohup mvn -q spring-boot:run \
    > "../logs/${module}-stdout.log" 2> "../logs/${module}-stderr.log" &)
}

wait_for_http() {
  local name=$1 url=$2 tries=${3:-40}
  for ((i = 1; i <= tries; i++)); do
    code=$(curl -s -o /dev/null -w "%{http_code}" "$url" 2>/dev/null || true)
    if [[ "$code" != "000" && -n "$code" ]]; then
      echo "  $name: up (HTTP $code)"
      return 0
    fi
    sleep 3
  done
  echo "ERROR: $name did not respond at $url after $((tries * 3))s - check logs/${name}-stderr.log" >&2
  exit 1
}

echo "== Checking native infra =="
check_infra "PostgreSQL" 5432
check_infra "Redis" 6379
check_infra "Kafka" 9092
check_infra "Ollama" 11434

echo "== Starting Config Server =="
start_module config-server
wait_for_http "config-server" "http://localhost:${CONFIG_SERVER_PORT}/api-gateway/default"

echo "== Starting Eureka =="
start_module eureka-server
wait_for_http "eureka-server" "http://localhost:${EUREKA_PORT}/"

# Port map matches CONVENTIONS.md.
declare -A CORE_PORTS=(
  [ai-service]=9081 [candidate-service]=9082 [matching-service]=9083 [job-service]=9084
  [enrichment-service]=9085 [workflow-service]=9086 [notification-service]=9087
)

echo "== Starting core services =="
for svc in "${CORE_SERVICES[@]}"; do
  start_module "$svc"
done
# actuator/health (every service has it via common's Phase 9d dependency) is a cheaper,
# uniform readiness signal than each service's own Swagger UI.
for svc in "${CORE_SERVICES[@]}"; do
  wait_for_http "$svc" "http://localhost:${CORE_PORTS[$svc]}/actuator/health"
done

echo "== Starting API Gateway =="
start_module api-gateway
wait_for_http "api-gateway" "http://localhost:${GATEWAY_PORT}/actuator/health"

echo
echo "All services up. Gateway: http://localhost:${GATEWAY_PORT}  Eureka: http://localhost:${EUREKA_PORT}  Zipkin (if started separately): http://localhost:9411"
echo "Logs: ./logs/*.log   Stop everything: ./stop-all.sh"
