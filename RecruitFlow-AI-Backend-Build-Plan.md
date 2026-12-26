# RecruitFlow AI — Backend Build Plan (Phase by Phase)

> For building with **Claude Code**, one phase per session.
> **No Docker for now** — native infra installs. Docker only at the end for deployment.
> **Order:** Backend (this doc) → Frontend → Dockerize.
> Every phase ends with a **Swagger/Postman test checkpoint** so you can verify before moving on.

---

## How to drive this with Claude Code

- **One phase per session.** Give Claude Code the microservices design doc + the phase section below. Build it, test it via Swagger, commit, then next phase.
- **Do not scaffold ahead.** Build phase N fully and test it green before touching N+1. Half-built services across the board = debugging hell.
- **Each phase has a Definition of Done (DoD).** Don't move on until it's met.

---

## Local run order (no Docker)

You'll run everything as native processes. Start things in this order every time:

```
1. Infra:  PostgreSQL(+pgvector) → Redis → Kafka(KRaft) → Ollama
2. Spring: Config Server → Eureka → core services → API Gateway
```

Use separate terminals (or tmux, or a simple `start-all.sh` that backgrounds each `mvn spring-boot:run`). **If native Kafka/Postgres install becomes painful, run only infra in Docker and keep your services native** — same learning, less pain.

---

## Port map (assign upfront, avoid clashes)

| Service | Port | | Service | Port |
|---|---|---|---|---|
| API Gateway | 8080 | | Enrichment | 8085 |
| AI Service | 8081 | | Workflow | 8086 |
| Candidate | 8082 | | Notification | 8087 |
| Matching | 8083 | | Eureka | 8761 |
| Job | 8084 | | Config Server | 8888 |
| Zipkin | 9411 | | Postgres/Redis/Kafka | 5432 / 6379 / 9092 |

---

# PHASE 0 — Environment + Project Skeleton

**Goal:** Every dependency installed and reachable; parent project builds.

**Install natively & verify:**
- JDK 17, Maven
- **PostgreSQL + pgvector** — install Postgres, then the pgvector extension; `CREATE EXTENSION vector;` in a test DB.
- **Redis** — `redis-cli ping` → `PONG`.
- **Kafka (KRaft mode, no Zookeeper)** — download binary, format storage, start broker; create + list a test topic.
- **Ollama** — install, then `ollama pull nomic-embed-text` and `ollama pull llama3.1`. Verify: `curl localhost:11434/api/embeddings` and `/api/generate`.

**Build (Claude Code):**
- **Maven multi-module monorepo**: parent POM + one module per service + a `common` module.
- **`common` module**: shared event DTOs (the Kafka payloads), a correlation-id filter, a global exception handler, shared base dependencies.
  - *Note (coupling tradeoff):* a shared events module is pragmatic for a solo project. The purist alternative is duplicated DTOs + a schema registry. Say this in interviews; use the shared module here.
- Conventions doc: package structure (`com.recruitflow.<service>`), port map, naming.

**Concepts:** monorepo vs polyrepo, shared-contract tradeoff.

**DoD:** all four infra pieces respond to a manual check; `mvn clean install` on the parent succeeds.

---

# PHASE 1 — AI Service (foundation, zero dependencies)

**Goal:** A standalone service that wraps Ollama. Everything else depends on this, so it's first.

**Build:**
- `springdoc-openapi` → Swagger UI at `/swagger-ui.html`.
- `EmbeddingProvider` + `LLMProvider` interfaces; `Ollama*` implementations (WebClient/RestClient to `localhost:11434`).
- Endpoints (kept **generic** — model access only, not business prompts):
  - `POST /embeddings` `{text}` → `float[]` (768-dim)
  - `POST /completions` `{prompt}` → text
  - `POST /completions/json` `{prompt}` → parsed JSON (forces JSON output; the callers use this for JD parse + scoring)
- **Redis caching:** cache embeddings by content-hash — never re-embed identical text.
- *Design note:* business prompts (JD parse, candidate scoring) live in the **calling** services, not here. AI Service = model access + caching + the future Azure swap point.

**Concepts:** provider abstraction, prompt→completion, forcing JSON output, embedding cache, tokens/context window.

**Test (Swagger):** embed a string → see 768 floats; complete a prompt → see text; call embed twice with same text → second is a cache hit (check logs/latency).

**DoD:** all three endpoints work via Swagger; caching verified.

---

# PHASE 2 — Candidate Service

**Goal:** Source of truth for candidate profiles; emits events.

**Build:**
- Own Postgres DB/schema. `Candidate` entity: facts + `structured` (jsonb: skills[], years_exp, seniority, location, current_role). **No vector here** — vectors live in Matching.
- Unique constraint `(source, external_ref)` for dedup.
- CRUD endpoints + a **seed loader** (~50 realistic fake candidates from a JSON file).
- **Kafka producer:** publish `candidate.created` / `candidate.updated`.

**Concepts:** database-per-service, event publishing, dedup.

**Test:** create/read candidates via Swagger; run a Kafka console consumer on the topic and confirm `candidate.created` fires.

**DoD:** CRUD works via Swagger; seeding works; events land on the topic.

---

# PHASE 3 — Matching Service, Part A (vectors + semantic search)

**Goal:** The "AI clicks" moment + your first cross-service event flow.

**Build:**
- Own Postgres + **pgvector**. Table `candidate_vector` (candidateId, `vector(768)`, minimal fields). **HNSW index** for cosine (`<=>`).
- **Kafka consumer:** on `candidate.created` → sync-call **AI Service** `/embeddings` → store vector. **Idempotent upsert** by candidateId (same event may arrive twice).
- Backfill the 50 seeded candidates (replay events or a one-time backfill endpoint).
- `POST /search` `{jd text}` → embed it → top-K candidates by cosine distance.

**Concepts:** embeddings, cosine similarity, HNSW, **idempotent consumer**, **eventual consistency** (candidate appears in search a moment *after* creation — verify the small delay; that's the point).

**Test (Swagger):** create a candidate in Candidate Service → within a moment, `POST /search` in Matching returns it ranked. Semantic check: search "JVM engineer" and confirm a "Java developer" ranks high despite no shared keyword.

**DoD:** create-in-Candidate → searchable-in-Matching works across services via events.

---

# PHASE 4 — Job Service

**Goal:** JD lifecycle + LLM-based structured extraction.

**Build:**
- Own DB. `Job` entity + `structured` (jsonb) + `status` (PROCESSING|READY|CLOSED) + `candidate_threshold`.
- `POST /jobs` `{raw JD}` → sync-call **AI Service** `/completions/json` with a JD-parse prompt → save Job(PROCESSING) → publish `job.created {jobId, structuredJD}` → return **202 Accepted**.
- `GET /jobs/{id}`.

**Concepts:** prompt engineering (JD → reliable JSON), async trigger, 202 semantics.

**Test (Swagger):** POST a raw JD → GET the job → confirm structured skills/years/seniority extracted correctly.

**DoD:** `job.created` carries clean structured JD; job saved as PROCESSING.

---

# PHASE 5 — Matching Service, Part B (RAG ranking + exceptions)

**Goal:** The full internal matching pipeline — the core AI feature.

**Build:**
- **Kafka consumer:** on `job.created` → embed JD → vector search top-K → **threshold check**:
  - enough candidates → proceed to ranking
  - not enough → publish `enrichment.requested {jobId, skills, deficit}` (wired live in Phase 6)
- **RAG ranking loop:** for each candidate → sync-call AI Service `/completions/json` with `(JD + profile)` → `{score, reasoning, concerns[]}` → save `JobCandidateMatch`.
- **Exception rules** (deterministic, on top of AI output): overqualified, skill-gap, career-gap, score-outlier, location-mismatch → set `exception_reason` + `ai_recommendation`.
- Publish `matching.completed {jobId}`; set job status READY.
- Endpoints: `GET /jobs/{id}/matches` (paginated, sorted by score), `GET /jobs/{id}/exceptions`.

**Concepts:** the real **RAG pipeline** (retrieve → augment prompt → generate), exception logic layered on AI, async batch processing, saga step.

**Test (async — important):** POST a job via Job Service Swagger, then **poll** `GET /jobs/{id}/matches` in Matching Swagger until it's populated.
*(Thanglish: idhu event-driven flow — POST panna udane result varaadhu. Trigger pannitu, GET endpoint-a repeat-a poll pannunga result varum varaikkum. Async testing intha maadhiri than — "fire, then poll.")*

**DoD:** internal-only end-to-end ranking works; matches ranked with reasoning; exceptions flagged.

---

# PHASE 6 — Enrichment Service

**Goal:** Pull external candidates when internal pool is too small. Completes the saga.

**Build:**
- **Kafka consumer:** on `enrichment.requested` → **GitHub API** (search users by skill/language) + a **mock external DB** (seeded JSON) → normalize into candidate schema → publish `candidate.discovered {profile}`.
- Candidate Service consumes `candidate.discovered` → persist → emits `candidate.created` → Matching embeds → job re-evaluated.
- **Re-trigger design:** Matching tracks jobs "awaiting enrichment"; when new candidates arrive and threshold is met (or a timeout fires), it resumes ranking. Document this explicitly — it's the trickiest part of the saga.
- GitHub **rate limiting** (Redis counter + backoff); dedup by `external_ref`.

**Concepts:** external integration, normalization, **saga forward-recovery**, rate limiting, timeout-based resumption.

**Test:** POST a job with a high threshold or niche skills (few internal matches) → confirm `enrichment.requested` fires → external candidates appear in Candidate Service → ranking eventually completes with them included.

**DoD:** full saga (job → enrichment → new candidates → ranking → completed) works end to end.

---

# PHASE 7 — Workflow Service

**Goal:** HR approval, audit trail, feedback loop.

**Build:**
- Own DB: `decision`, `audit_log`.
- Consume `matching.completed` (shortlist is ready for review).
- Endpoints: `POST /matches/{id}/approve`, `/reject`, `/request-info` (+ `hr_notes`) → write decision + audit → publish `decision.made`.
- `GET /jobs/{id}/audit`.
- **Feedback loop (optional):** Matching consumes `decision.made` → re-rank remaining PENDING candidates.

**Concepts:** workflow state machine, audit design, event-driven feedback.

**Test (Swagger):** approve/reject a match → GET audit trail → confirm the decision + actor + timestamp logged.

**DoD:** decisions persist, audit is complete, `decision.made` fires.

---

# PHASE 8 — Notification Service

**Goal:** Tell HR when things are ready.

**Build:**
- Consume `matching.completed` and `decision.made`.
- Start simple: **log + DB record** each notification. Then add **WebSocket** push (for the future dashboard). Email (SMTP) optional.

**Concepts:** fan-out consumers, real-time push vs store.

**Test:** trigger the events → confirm notifications recorded (and WebSocket message received if a test client is connected).

**DoD:** notifications generated on the right events.

---

# PHASE 9 — Cross-Cutting Hardening (make it "proper" microservices)

Build these **after** core logic works, so you're not fighting infra while iterating on features.

**9a — Service Discovery (Eureka):** register all services; switch sync calls to AI Service from hardcoded `localhost:8081` to **service-name** resolution via a load-balanced client.

**9b — Config Server (Spring Cloud Config):** externalize DB URLs, model names, thresholds into a config repo; services fetch on boot. No config duplicated across services.

**9c — API Gateway (Spring Cloud Gateway):** single entry on 8080; route to services; **JWT auth**; **Redis rate limiting**; inject a **correlation-id** header.

**9d — Distributed Tracing (Micrometer Tracing + Zipkin):** propagate correlation-id across **REST and Kafka headers**; view a full job flow as one trace in Zipkin.

**9e — Resilience4j on AI calls:** circuit breaker, retry, timeout, bulkhead, and **fallback to similarity-only ranking** when AI Service is down.

**Concepts:** discovery, centralized config, edge concerns, end-to-end tracing, resilience.

**Test:** hit everything **through the gateway** (8080) with a JWT; open Zipkin and confirm one request spans Gateway→Job→AI→Kafka→Matching→AI; kill AI Service and confirm the circuit breaker trips and ranking degrades gracefully instead of crashing.

**DoD:** requests enter via gateway, are traceable end-to-end, and survive an AI Service outage.

---

# PHASE 10 — Backend Integration + Test Assets

**Goal:** A clean, reproducible, testable backend.

**Build:**
- **Full saga smoke test:** post job → enrichment → ranking → notify → approve → audit, all green.
- **Postman collection:** environment variables (gateway base URL, JWT), one folder per flow, example requests, and basic test assertions (status codes, response shape).
- **Swagger:** per-service UIs; optionally aggregate them behind the gateway.
- `start-all.sh` (native run in correct order) + a README documenting the run order and seed steps.

**DoD:** fresh clone → start in order → run the Postman collection → all green. This is your demo-ready backend.

---

# PART 2 — Frontend (after backend is done; detailed plan comes later)

Brief preview so you see where it heads — **we plan this properly once the backend is green:**
- React + TypeScript dashboard: job list, post-JD form, ranked shortlist with AI reasoning, exceptions panel with recommendations, approve/reject actions, audit view, real-time notifications via WebSocket.
- Talks only to the API Gateway.

# PART 3 — Dockerize + Deploy (final step)

- Docker Compose for infra + all services; then Kubernetes (Deployments, HPA on Matching, ConfigMaps/Secrets, cluster-DNS discovery replacing Eureka).
- The Azure OpenAI swap in AI Service happens around here for the "production" narrative.

---

## Phase → concept quick map (for your resume talking points)

| Phase | Headline concept you can defend in an interview |
|---|---|
| 1 | Provider abstraction, embedding cache |
| 2 | Database-per-service, event publishing |
| 3 | Vector search, HNSW, idempotency, **eventual consistency** |
| 4 | Prompt engineering, structured LLM output |
| 5 | **RAG pipeline**, exception logic, async batch |
| 6 | **Choreography saga**, external integration, rate limiting |
| 7 | Workflow state machine, audit, feedback loop |
| 8 | Fan-out consumers, real-time push |
| 9 | Gateway, discovery, config, **distributed tracing**, **resilience** |
| 10 | End-to-end testability |
