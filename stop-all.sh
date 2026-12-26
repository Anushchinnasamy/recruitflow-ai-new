#!/usr/bin/env bash
# Stops every RecruitFlow AI service started by start-all.sh (Config Server, Eureka, the
# eight core services, API Gateway). Leaves native infra (Postgres/Redis/Kafka/Ollama)
# running - that's managed outside this script, same as start-all.sh never starts it.
#
# Windows/Git Bash only: finds each service by the port it listens on (netstat) and
# kills the owning process (taskkill). Safe to re-run - ports with nothing listening are
# just skipped.

set -uo pipefail

PORTS=(9888 9761 9080 9081 9082 9083 9084 9085 9086 9087)

for port in "${PORTS[@]}"; do
  pid=$(netstat -ano 2>/dev/null | grep -E "0\.0\.0\.0:${port} " | grep LISTENING | awk '{print $5}' | head -1)
  if [[ -n "${pid:-}" ]]; then
    echo "Stopping port $port (pid $pid)"
    taskkill //F //PID "$pid" //T >/dev/null 2>&1 || true
  fi
done

echo "All RecruitFlow AI services stopped. Native infra (Postgres/Redis/Kafka/Ollama) left running."
