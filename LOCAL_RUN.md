# RecruitFlow AI — Local Run (no-infra mode)

**Honest phrasing:** RecruitFlow is *designed for* Kafka/Redis-scale architecture,
with the patterns implemented locally behind abstractions: a database
transactional outbox + in-process async events instead of a Kafka broker, and
in-memory/Caffeine cache + rate limiting instead of Redis. **The live/local
runtime does not require or use Kafka or Redis.** Swapping in Kafka/Redis is a
profile/config change at the publisher/cache seams, not a redesign.
See [docs/interview-system-design.md](docs/interview-system-design.md).

## What runs

| Service | Port | Notes |
|---|---|---|
| API Gateway | 9080 | JWT edge check, in-memory token-bucket rate limit |
| AI Service | 9081 | Gemini primary; deterministic fallback; Ollama optional |
| Candidate Service | 9082 | Profiles + 50-candidate seed |
| Matching Service | 9083 | Local JSON vectors + Java cosine (pgvector optional) |
| Job Service | 9084 | JD lifecycle, structured extraction via AI Service |
| Enrichment Service | 9085 | GitHub + mock sourcing (in-memory rate limit) |
| Workflow Service | 9086 | Auth/JWT, HR decisions, audit, admin bootstrap |
| Notification Service | 9087 | Log-only mail by default (status `LOGGED`) |
| Eureka | 9761 | Registry (services register; local traffic is direct) |
| Config Server | 9888 | Serves `config-repo/` (local services are self-contained and don't block on fetching it; infra profile re-enables import) |
| PostgreSQL (portable) | 55432 | One local DB `recruitflow_local`, no pgvector needed |

No Kafka, Redis, Ollama, Docker or pgvector is started or required.

## Prerequisites

- JDK 17+ (21 works) and Maven 3.9+ — or the portable copies under
  `~/workspace/tools/` (auto-detected by the script).
- Portable PostgreSQL binaries: set `PG_BIN` to its `bin/` directory, or have
  `pg_ctl` on PATH. The script initialises `.local/postgres-data` on first run.

## Start / stop

```bash
cp .env.example .env        # optional; add GEMINI_API_KEY if you have one
./start-local.sh            # builds if needed, starts Postgres + all services, seeds
./stop-local.sh             # stops services + Postgres (KEEP_PG=1 to keep DB up)
```

Seeded automatically: admin `admin@recruitflow.test` / `ChangeMe123!`
(override via `ADMIN_BOOTSTRAP_*`), 50 seed candidates (`POST /candidates/seed`,
idempotent), and one sample Senior Java job if no jobs exist yet
(`SEED_LOCAL=0` disables seeding).

## AI provider

- **Gemini (primary):** `GEMINI_API_KEY` env var only (never commit it),
  `GEMINI_MODEL` default `gemini-2.0-flash`, embeddings via `embedContent`
  (`GEMINI_EMBEDDING_MODEL`, default `text-embedding-004`, 768-dim).
  Used for JD extraction, candidate scoring and resume extraction prompts.
- **No key / Gemini error:** deterministic local fallback — skill-dictionary
  extraction, skill-overlap scoring, hashed bag-of-words embeddings. The full
  flow still works end-to-end; reasoning text says it is fallback scoring.
- **Ollama (optional):** `AI_PROVIDER=ollama` with a local Ollama running.

## How events flow locally

`job.created` → Matching ranks → `matching.completed` → Workflow + Notification
+ Job status; HR decision → `decision.made` → Matching + Notification.
Publishers write an `event_outbox` row in PostgreSQL (same transaction as the
domain write where applicable) and publish an in-process Spring event; each
consumer service polls the outbox (1s), claims deliveries per consumer in
`event_delivery` (at-least-once, max 5 attempts), and dispatches `@Async` to
the *same handler methods* the `@KafkaListener`s call under the infra profile.
Topics/keys/consumer names are identical to the Kafka design.

Cache/rate-limit seams: embedding cache = Caffeine, gateway + GitHub rate
limits = in-memory token/window buckets. Vectors: JSON embeddings in
`candidate_vector_local` + Java cosine; pgvector (`candidate_vector`, `<=>`)
is the Supabase/infra option — see `supabase/schema.sql`.
Mail: `notification.mail.mode=log` default (rendered, logged, recorded as
`LOGGED`); set `smtp` + `MAIL_*` for real delivery.

## Verify with curl

```bash
TOKEN=$(curl -s -X POST localhost:9080/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@recruitflow.test","password":"ChangeMe123!"}' | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
curl -s localhost:9080/candidates -H "Authorization: Bearer $TOKEN" | head -c 400; echo
JOB=$(curl -s -X POST localhost:9080/jobs -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"rawJd":"Senior Java Backend Engineer. Spring Boot, Microservices, PostgreSQL, Docker, AWS. 4+ years. Chennai.","candidateThreshold":3}')
echo "$JOB"
JOB_ID=$(echo "$JOB" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
sleep 5
curl -s "localhost:9080/jobs/$JOB_ID/matches" -H "Authorization: Bearer $TOKEN"; echo
curl -s "localhost:9080/notifications?jobId=$JOB_ID" -H "Authorization: Bearer $TOKEN"; echo
# approve first match (replace MATCH_ID), then check audit + notifications again
curl -s -X POST localhost:9080/matches/MATCH_ID/approve -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"hrNotes":"Strong fit"}'; echo
curl -s "localhost:9080/jobs/$JOB_ID/audit" -H "Authorization: Bearer $TOKEN"; echo
```

## Optional infra profile (Kafka/Redis/pgvector/SMTP/Eureka LB)

With Kafka on 9092, Redis on 6379 and pgvector available:

```bash
SPRING_PROFILES_ACTIVE=infra ./start-local.sh
```

This flips `recruitflow.events.mode=kafka`, `cache.mode=redis`,
`discovery.mode=eureka`, `vector.mode=pgvector`, Flyway migrations, Redis
gateway rate limiting and SMTP mail via `application-infra.yml` /
`config-repo/*-infra.yml`. This profile is designed/configured but was **not**
live-verified in the no-infra local revival (no broker was run).
