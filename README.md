# RecruitFlow AI

AI-powered recruitment platform - Spring Boot microservices, event-driven (Kafka), RAG
candidate ranking (Ollama), service discovery + centralized config + gateway + tracing +
resilience (Spring Cloud, Phase 9). Built phase-by-phase per
`RecruitFlow-AI-Backend-Build-Plan.md`; conventions and hard-won lessons from each phase
are in `CONVENTIONS.md`.

## Local run (no-infra mode) — start here

RecruitFlow is designed for Kafka/Redis-scale architecture, with the patterns
implemented locally behind abstractions: a database transactional outbox +
in-process async events instead of a Kafka broker, and in-memory/Caffeine
cache + rate limiting instead of Redis. **The live/local runtime does not
require or use Kafka or Redis** (nor Ollama, Docker or pgvector). Gemini is
the primary AI provider (`GEMINI_API_KEY` env only, model default
`gemini-2.0-flash`) with a deterministic local fallback when no key is set;
Ollama is optional (`AI_PROVIDER=ollama`).

```bash
./start-local.sh   # portable PostgreSQL + all services on 9080-9087/9761/9888, seeded
./stop-local.sh
```

**Candidate role:** public careers portal (`/careers`, no login), candidate
signup/login (`candidate@recruitflow.ai` / `candidate1234` seeded), candidate
dashboard/jobs/applications/profile with resume upload (PDF/DOCX/TXT, Gemini
parse or local fallback), apply with duplicate prevention, AI match
score/reasoning, status timeline + withdraw. Applications appear in HR
Candidates/Pipeline/Matches with an HR notification; HR status updates are
visible to the candidate. Laptop test guide: [LAPTOP_RUN.md](LAPTOP_RUN.md).

Full guide: [LOCAL_RUN.md](LOCAL_RUN.md). Interview/system-design phrasing and
the Kafka/Redis scale path: [docs/interview-system-design.md](docs/interview-system-design.md).
The Kafka/Redis/Ollama setup described below is the optional `infra` profile
(`SPRING_PROFILES_ACTIVE=infra`), not the default local runtime.

## Architecture at a glance

| Service | Port | Role |
|---|---|---|
| API Gateway | 9080 | Single entry point - routing, JWT auth, rate limiting, correlation-id |
| AI Service | 9081 | Ollama wrapper (embeddings/completions), embedding cache. Internal only - not routed through the gateway |
| Candidate Service | 9082 | Candidate profiles, source of truth |
| Matching Service | 9083 | pgvector search + RAG ranking + enrichment saga orchestration |
| Job Service | 9084 | JD lifecycle, LLM structured extraction |
| Enrichment Service | 9085 | External sourcing (GitHub + mock DB) when the internal pool is too small |
| Workflow Service | 9086 | Auth (JWT issuance), HR approve/reject/request-info, audit trail |
| Notification Service | 9087 | Email notifications (SMTP), notification log |
| Eureka | 9761 | Service registry |
| Config Server | 9888 | Centralized config, backed by `config-repo/` |
| Zipkin | 9411 | Distributed tracing UI (started separately - see below) |

Every service registers with Eureka and fetches its config from Config Server on boot
(Phase 9a/9b). Cross-service calls resolve peers by name (`http://job-service`, not
`http://localhost:9084`) via a load-balanced `RestClient`. All external traffic should go
through the gateway (9080), which also does the edge JWT check - calling a service
directly on its own port bypasses that check (each service still enforces its own
`@PreAuthorize` role rules independently, per Phase 7a).

## Prerequisites (native infra, no Docker)

Install once, per Phase 0 / `CONVENTIONS.md`'s "Infra deviations" table:

- JDK 17, Maven
- PostgreSQL + pgvector (`CREATE EXTENSION vector;`)
- Redis (or Redis-protocol-compatible, e.g. Memurai on Windows)
- Kafka 3.x+, KRaft mode (no Zookeeper)
- Ollama, with `embeddinggemma` and `qwen2.5:3b` pulled (see `CONVENTIONS.md` if your
  machine uses different model names - AI Service must be told to match)

Start these first, every session, before running anything below:

```
PostgreSQL, Redis  -> native Windows services, start automatically
Ollama              -> background tray app
Kafka                -> cd C:\kafka && bin\windows\kafka-server-start.bat config\server.properties
```

`start-all.sh` checks all four are reachable and fails fast with a clear message if one
isn't - it does not start them for you.

## Running the backend

```bash
./start-all.sh
```

Starts Config Server -> Eureka -> the eight core services -> API Gateway, in that order,
waiting for each stage's health check before moving on. Logs land in `./logs/*.log`.

```bash
./stop-all.sh
```

Stops everything `start-all.sh` started (leaves native infra running). **Stop the stack
when you're not actively using it** - this is known to run into real memory pressure on
an 8GB machine with the full stack + Postgres + Kafka + a local LLM all running at once
(see `CONVENTIONS.md`, Phase 7's notes).

Zipkin is optional and started separately (Phase 9d is fully functional without it -
traces just won't be visible anywhere):

```bash
java -jar zipkin-server-*-exec.jar   # download once via: mvn dependency:get -Dartifact=io.zipkin:zipkin-server:LATEST:jar:exec
```

then browse `http://localhost:9411`.

## First-time setup after a fresh clone

1. Bootstrap admin: the first time Workflow Service starts with an empty `users` table,
   it seeds an admin automatically (`AdminBootstrap`) -
   `admin@recruitflow.test` / `ChangeMe123!` by default. Override via
   `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` env vars before first boot if you
   don't want the default credentials in a real environment.
2. Seed candidates: `POST http://localhost:9080/candidates/seed` (or via Swagger at
   `http://localhost:9082/swagger-ui/index.html`) - loads ~50 realistic fake candidates
   from a JSON file. Safe to re-run; duplicates are skipped by the `(source, external_ref)`
   unique constraint.
3. Log in: `POST http://localhost:9080/auth/login` with the admin credentials above to
   get a JWT. Every gateway route except `POST /auth/login` requires
   `Authorization: Bearer <token>`.

The Postman collection (below) automates all three.

## Postman collection

`postman/RecruitFlowAI.postman_collection.json` + `postman/RecruitFlowAI.postman_environment.json`.

Import both into Postman (or run via [Newman](https://github.com/postmanlabs/newman)),
select the "RecruitFlow AI - Local" environment, and run the whole collection folder by
folder (Auth -> Candidates -> Jobs -> Matching -> Workflow -> Notifications) or as one
run. `Auth > Login` stores the JWT in `{{jwt}}` for every other request automatically.

**Ranking is asynchronous** (`job.created` -> Kafka -> Matching Service -> AI Service
per candidate, RAG-scored one at a time) - depending on machine/model speed this can take
anywhere from a few seconds to a couple of minutes. `Matching > Get Matches for Job`
self-polls (up to 20 times) until matches appear, so the rest of the collection
(Workflow's approve/reject/audit) has something real to act on. Run via Newman with a
delay so each poll actually waits:

```bash
newman run postman/RecruitFlowAI.postman_collection.json \
  -e postman/RecruitFlowAI.postman_environment.json \
  --delay-request 3000
```

All 21 requests / 37+ assertions pass green against a freshly-started stack (verified
live in Phase 10, including the full saga below).

## Full saga (what "green" actually means end-to-end)

Verified live, Phase 10: post a job with a candidate threshold the internal pool can't
meet -> Matching Service parks it `awaiting_enrichment` and publishes
`enrichment.requested` -> Enrichment Service sources candidates from GitHub (falls back
to a mock DB on failure/rate-limit) -> Candidate Service persists them and re-emits
`candidate.created` -> Matching Service backfills their vectors; if the threshold is
still short when `EnrichmentTimeoutChecker`'s window elapses (default 2 minutes,
`matching.enrichment.timeout-minutes`), it proceeds anyway with a degraded shortlist
(forward recovery, never stuck) -> `matching.completed` fires -> Notification Service logs
an HR "shortlist ready" notification -> HR approves a match through the gateway ->
Workflow Service records the decision (real authenticated actor, not a placeholder) and
publishes `decision.made` -> Notification Service attempts a candidate email -> the audit
trail (`GET /jobs/{id}/audit`) shows the decision.

**About email delivery in local dev:** this repo's `config-repo/notification-service.yml`
points at Mailtrap's sandbox SMTP host but ships no real credentials
(`MAIL_USERNAME`/`MAIL_PASSWORD` env vars, unset by default). Without them, real sends
correctly fail after 3 attempts and the notification log shows `status: FAILED` -
**that's the retry-with-backoff and "failures visible, not silent" design working
exactly as intended** (Phase 8 addendum), not a bug. Set those two env vars to a real
Mailtrap inbox's credentials before demoing actual email delivery.

## Distributed tracing (Zipkin) - a real gotcha found in Phase 10

If Zipkin is down when a request comes in, span reporting must silently degrade to "no
trace," never block the request. Boot's default Zipkin sender timeouts are long enough
that, discovered live, a single slow AI Service call combined with a down Zipkin hung a
Kafka consumer thread for **over 8 minutes**. Fixed with explicit short timeouts in
`config-repo/application.yml`:

```yaml
management:
  zipkin:
    tracing:
      connect-timeout: 1s
      read-timeout: 2s
```

Worth knowing if you ever remove or shorten these: Zipkin being down should never be able
to make a request hang, only make its trace missing.

## Swagger

Each service exposes its own Swagger UI at `http://localhost:<port>/swagger-ui/index.html`
(Enrichment Service has none - it's purely event-driven, no REST API of its own). Not
aggregated behind the gateway - the build plan calls that optional, and per-service UIs
are sufficient for this project's scope.

## Repo layout

```
recruitflow-ai/                  parent aggregator POM (packaging=pom)
├── common/                      shared DTOs, correlation-id filter, exception handler,
│                                 JWT service, tracing/actuator/resilience4j deps
├── eureka-server/                service registry (Phase 9a)
├── config-server/                centralized config server (Phase 9b)
├── config-repo/                  the actual config Config Server serves - one <service>.yml
│                                 plus a shared application.yml
├── api-gateway/                  Spring Cloud Gateway, reactive (Phase 9c)
├── ai-service/ candidate-service/ matching-service/ job-service/
├── enrichment-service/ workflow-service/ notification-service/
├── postman/                      Postman collection + environment
├── start-all.sh / stop-all.sh
└── logs/                        gitignored - every service's stdout/stderr when run
                                  via start-all.sh
```

See `CONVENTIONS.md` for package structure, naming, the port map (and why it's shifted
+1000 from the build plan's original scheme on this machine), and a phase-by-phase log of
patterns and gotchas found live - worth reading before extending any service.
