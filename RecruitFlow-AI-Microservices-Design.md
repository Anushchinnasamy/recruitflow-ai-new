# RecruitFlow AI — Microservices System Design

> AI-powered recruitment platform, built as a **distributed system** to apply real system-design concepts.
> **Stack:** Java 17, Spring Boot 3.2, Spring Cloud, Kafka, PostgreSQL + pgvector, Redis, Ollama, React, Docker.
> **AI approach:** Ollama-first, isolated behind a dedicated AI Service → swappable to Azure OpenAI.

---

## 0. The honest framing (read first)

You're using microservices to *demonstrate mastery*, not because a 50-candidate demo needs 8 services. That's a valid reason — but own the tradeoff out loud:

| You gain | You pay |
|---|---|
| Independent scaling of the AI-heavy Matching service | High ops overhead (8 services + Kafka + gateway + discovery) |
| Fault isolation (Ollama down ≠ whole app down) | Distributed transactions are hard (saga complexity) |
| Real DDD / event-driven / resilience practice | Eventual consistency bugs, harder debugging |
| Strong interview narrative | Slower to build; more moving parts locally |

**Interview line:** *"I split by bounded context, used choreography-based sagas over Kafka for the cross-service workflow, and accepted eventual consistency because the domain tolerates it. If this were a real product at low scale, I'd have started monolith-first and strangled out services — but the goal here was to apply the patterns end-to-end."*

**One reality check on AI scaling:** local Ollama is a *single instance* — a bottleneck no amount of service-splitting fixes in dev. The "scale AI workers independently" story only fully materializes with hosted inference (Azure OpenAI) or multiple Ollama replicas. Say this honestly; don't oversell.

---

## 1. Service decomposition (bounded contexts / DDD)

Each service owns **one bounded context** and **its own database** (no shared DB — services talk via APIs/events).

| Service | Bounded context | Owns (its DB) |
|---|---|---|
| **API Gateway** | Edge routing, auth, rate limit | — (stateless) |
| **Job Service** | Job/JD lifecycle, LLM parse | jobs, structured JD |
| **Candidate Service** | Candidate profiles (source of truth) | candidates, profiles |
| **AI Service** | Model access: embeddings + LLM completions | — (wraps Ollama; Redis cache) |
| **Matching Service** | Vector search + RAG ranking + exceptions | **pgvector** (candidate vectors, matches) |
| **Enrichment Service** | External sourcing (GitHub, mock DB) | enrichment jobs/log |
| **Workflow Service** | HR approval, decisions, audit | decisions, audit_log |
| **Notification Service** | Email / WebSocket / Slack | notification log |

**Why AI is its own service:** single place for model access, caching, rate-limiting, and the Ollama→Azure swap. Every other service that needs AI calls *this one*. Single Responsibility at the system level.

**Why Matching owns pgvector:** all vector concerns (candidate embeddings, JD embedding, similarity search) live in one place. Candidate *facts* live in Candidate Service; candidate *vectors* live in Matching. They stay in sync via events (Section 6).

---

## 2. Architecture

```
                        ┌──────────────┐
                        │   React UI   │
                        └──────┬───────┘
                               │
                     ┌─────────▼──────────┐
                     │    API Gateway     │  auth (JWT), routing,
                     │ (Spring Cloud GW)  │  rate-limit, correlation-id
                     └─────────┬──────────┘
        ┌──────────────┬───────┼────────┬───────────────┐
        ▼              ▼       ▼         ▼               ▼
  ┌──────────┐  ┌───────────┐ │  ┌────────────┐  ┌────────────┐
  │   Job    │  │ Candidate │ │  │  Matching  │  │  Workflow  │
  │ Service  │  │  Service  │ │  │  Service   │  │  Service   │
  └────┬─────┘  └─────┬─────┘ │  └─────┬──────┘  └─────┬──────┘
       │              │       │        │               │
       │  (sync REST for AI)  │        │               │
       └──────────────┴───────┴────────┴──────┐        │
                                              ▼        │
                                       ┌────────────┐  │
                                       │ AI Service │  │
                                       │ (Ollama)   │  │
                                       └─────┬──────┘  │
                                             ▼         │
                                       ┌──────────┐    │
                                       │  Ollama  │    │
                                       └──────────┘    │
                                                       │
  ┌─────────────┐   ┌──────────────┐                   │
  │ Enrichment  │   │ Notification │                   │
  │  Service    │   │   Service    │                   │
  └──────┬──────┘   └──────▲───────┘                   │
         │                 │                           │
  ═══════▼═════════════════▼═══════════════════════════▼═══════
                     KAFKA (event bus)
  ═════════════════════════════════════════════════════════════

  Cross-cutting infra:
  ┌──────────────┐  ┌───────────────┐  ┌──────────────┐
  │ Config Server│  │ Service Disc. │  │ Zipkin / OTel│
  │(Spring Cloud)│  │  (Eureka)     │  │  tracing     │
  └──────────────┘  └───────────────┘  └──────────────┘

  Per-service DBs: each service → its own Postgres schema/instance.
  Redis: AI Service cache + gateway rate-limit counters.
```

---

## 3. Communication: sync vs async (a core decision)

**Rule:** *"Query = sync. Command/notify = async."*

- **Synchronous (REST, later gRPC)** — when the caller **needs the result now**:
  - Any service → **AI Service** (embed / complete). You can't rank without the score.
  - Gateway → services (user is waiting on the HTTP response for reads).

- **Asynchronous (Kafka events)** — when you **fire-and-forget** or fan-out:
  - Job posted, candidate discovered, matching completed, decision made.
  - Decouples services, buffers load, enables independent scaling and retries.

**Intuition (Thanglish):** Sync nu solradhu phone call — answer varaikkum wait pannuve. Async nu solradhu WhatsApp message — anuppitu unn velaya paaru, avan ready aana reply pannuvaan. AI score venum-na phone call (sync). "Job post aachu, yaaraavadhu process pannunga" nu solradhu WhatsApp message (async event).

---

## 4. Core distributed flow — the Saga (choreography)

The "job posted → shortlist ready" flow spans 4-5 services. There's no single database transaction across them, so we use a **saga**: a sequence of local transactions, each triggering the next via events. We use **choreography** (services react to events) over **orchestration** (a central coordinator).

**Saga / choreography (Thanglish):** Ovvoru service-um oru dancer madhiri — coordinator kandippa illa. Oru dancer step mudichi signal (event) kuduthaan, adutha dancer adha paathu than step start pannuvaan. Ellarum events-a paathu react pannuvaanga. Adhu thaan choreography. (Orchestration-la oru conductor ellathaiyum direct pannuvaan — we're *not* doing that here, but mention it as the alternative.)

```
1. HR → Gateway → Job Service: POST /jobs (raw JD)
      Job Service: sync-call AI Service → parse JD to structured JSON
      Local txn: save Job (status=PROCESSING)
      Publish  ► job.created {jobId, structuredJD}          → returns 202 to HR

2. Matching Service consumes job.created:
      sync-call AI Service → embed JD
      pgvector top-K search over candidate vectors it already holds
      IF count >= threshold → go to step 4
      ELSE Publish ► enrichment.requested {jobId, skills, deficit}

3. Enrichment Service consumes enrichment.requested:
      GitHub API + mock DB → raw external profiles
      Publish ► candidate.discovered {profile}  (one per candidate)
        → Candidate Service persists → Publish ► candidate.created {candidateId,...}
        → Matching Service consumes candidate.created → embed → store vector
      (re-triggers evaluation for the waiting job)

4. Matching Service — RAG ranking:
      for each candidate → sync-call AI Service (JD + profile) → {score, reasoning, concerns}
      apply exception rules → save JobCandidateMatch rows (its DB)
      Publish ► matching.completed {jobId}

5. Notification Service consumes matching.completed → notify HR (WebSocket/email)
   Workflow Service consumes matching.completed → shortlist ready for review

6. HR decides → Workflow Service saves decision + audit
      Publish ► decision.made {matchId, APPROVED|REJECTED}
      Matching Service (optional) consumes → feedback re-rank of remaining PENDING
```

**Compensation:** if enrichment fails permanently, saga doesn't roll back the job — it degrades to "internal-only shortlist" and flags it. Sagas favor *forward recovery / graceful degradation* over rollback here.

---

## 5. Data ownership & eventual consistency

**The classic distributed-systems problem:** candidate data lives in Candidate Service, but Matching Service needs candidate *vectors*. We don't share a DB. So Matching keeps its **own copy** of what it needs (the vector + minimal fields), synced via `candidate.created` / `candidate.updated` events.

**Eventual consistency (Thanglish):** Rendu service-kum data same-a irukka konja neram aagum — instant-a illa. Candidate create aana udane, adhoda vector Matching-la varadhukku few milliseconds/seconds delay irukkum (event travel + embed time). Adhukku pera "eventually consistent." Recruitment domain-la idhu OK — oru candidate 2 seconds late-a searchable aana onnum udanju poidaadhu. **Idha domain tolerate pannuma-nu yosichi than eventual consistency choose pannanum** — banking-la idha pannala, aana ithukku fine.

- **Idempotent consumers:** the same `candidate.created` event may arrive twice → use `(candidateId)` upsert so re-processing is safe.
- **Dead Letter Queue:** poison events (bad data, repeated failures) → DLQ topic for inspection, not infinite retry.

---

## 6. Event catalog (Kafka topics)

| Event | Producer | Consumers | Payload (key fields) |
|---|---|---|---|
| `job.created` | Job | Matching | jobId, structuredJD |
| `candidate.discovered` | Enrichment | Candidate | raw profile |
| `candidate.created` | Candidate | Matching | candidateId, profile |
| `candidate.updated` | Candidate | Matching | candidateId, profile |
| `enrichment.requested` | Matching | Enrichment | jobId, skills, deficit |
| `matching.completed` | Matching | Notification, Workflow | jobId |
| `decision.made` | Workflow | Matching, Notification | matchId, decision |

**Partitioning:** key `job.created` / `matching.*` by `jobId` so all events for one job land on the same partition → ordered processing per job, parallelism across jobs.

---

## 7. Resilience patterns (Resilience4j)

The AI Service is your riskiest dependency (Ollama slow/down). Wrap every sync call to it:

- **Circuit breaker** — after N failures, stop calling AI Service for a cooldown; fail fast instead of piling up threads.
- **Retry with backoff** — transient blips (model warming up) retried a few times.
- **Timeout** — cap each LLM call (e.g. 10s); a hung model shouldn't hang the request.
- **Fallback** — if RAG scoring is unavailable, **degrade to similarity-only ranking** and mark those matches "AI-reasoning pending." System stays useful.
- **Bulkhead** — isolate the AI-call thread pool so a slow AI Service can't starve the whole Matching service.

**Circuit breaker (Thanglish):** Fuse madhiri. AI Service repeated-a fail aana, breaker "trip" aagi konja neram call panna maataan — server-a overload panradha thavikkradhukku. Cooldown mudinja, konjam test call vitu, OK-na normal-a return aagum.

Kafka gives async resilience for free: consumer down → events wait in the topic → processed when it's back.

---

## 8. Cross-cutting concerns

- **API Gateway (Spring Cloud Gateway):** single entry, JWT auth, rate limiting (Redis), routing, injects a **correlation-id** header for tracing.
- **Config Server (Spring Cloud Config):** centralized config (DB URLs, model names, thresholds) — no config duplicated across 8 services.
- **Service Discovery (Eureka):** services find each other by name, not hardcoded host:port. (In K8s later, this becomes cluster DNS.)
- **Distributed tracing (Micrometer Tracing + Zipkin/OTel):** one request touches Gateway→Job→AI→Kafka→Matching→AI. Propagate the correlation-id across REST **and** Kafka headers so you can see the whole trace. Without this, debugging a distributed system is misery.
- **Centralized logging:** ship logs with correlation-id to one place (Loki/ELK) so you can grep one request across all services.
- **Security:** auth at the gateway; internal services trust gateway-forwarded identity (or mTLS later). Audit every HR decision.

---

## 9. Deployment

**Now — Docker Compose** (one command, whole system up):
- Each Spring Boot service = one container.
- Infra containers: Kafka (KRaft mode, no Zookeeper), Postgres, Redis, Eureka, Config Server, Zipkin, Ollama.
- **Dev pragmatism:** running 8 separate Postgres instances locally is painful. Use **one Postgres container with a separate schema/database per service** — logically "database per service," physically one container. Honest, standard dev compromise.

**Later — Kubernetes:** each service = a Deployment + Service; HPA autoscaling on Matching; discovery via cluster DNS (drop Eureka); config via ConfigMaps/Secrets.

---

## 10. Realistic build order (don't build all 8 at once)

You'll drown if you scaffold everything upfront. Grow it:

**Milestone 1 — the AI core, distributed.**
Candidate Service + AI Service + Matching Service + Kafka + pgvector.
Prove: create candidate → event → embed → vector search works *across services*. **This is the AI learning + your first real event flow.**

**Milestone 2 — job flow end-to-end.**
Job Service + Gateway. JD parse → `job.created` → Matching → RAG ranking → `matching.completed`.

**Milestone 3 — enrichment.**
Enrichment Service. Threshold breach → external sourcing → `candidate.discovered` → back into the loop. (Full saga now visible.)

**Milestone 4 — HR workflow.**
Workflow Service: approval, exceptions, audit, `decision.made` feedback re-rank.

**Milestone 5 — production-grade cross-cutting.**
Config Server, Eureka, Zipkin tracing, Resilience4j, Notification Service.

**Milestone 6 — polish.**
React dashboard, Azure OpenAI swap in AI Service, Docker Compose → K8s (optional).

---

## 11. Concepts-applied checklist (for resume + interview)

- [x] **DDD** — bounded contexts, one service per context
- [x] **Database per service** — no shared DB, sync via events
- [x] **API Gateway** — edge auth, routing, rate limiting
- [x] **Service discovery + centralized config** — Eureka, Spring Cloud Config
- [x] **Event-driven architecture** — Kafka, topics, partitioning by key
- [x] **Choreography-based Saga** — distributed workflow without a central orchestrator
- [x] **Eventual consistency** — data duplication across services, justified by domain
- [x] **Idempotent consumers + DLQ** — safe reprocessing, poison-message handling
- [x] **Resilience** — circuit breaker, retry, timeout, bulkhead, fallback (Resilience4j)
- [x] **Distributed tracing** — correlation-id across REST + Kafka
- [x] **RAG / vector search** — the AI core (pgvector + LLM)
- [x] **Provider abstraction** — Ollama → Azure swap in one service
- [x] **Containerized deploy** — Docker Compose → Kubernetes

---

## 12. Tech stack

| Concern | Choice |
|---|---|
| Services | Java 17, Spring Boot 3.2 |
| Cloud patterns | Spring Cloud Gateway, Config, Eureka |
| Messaging | Apache Kafka (KRaft) |
| Vector + relational | PostgreSQL + pgvector (Matching); Postgres per service |
| Cache / rate-limit | Redis |
| Resilience | Resilience4j |
| Tracing | Micrometer Tracing + Zipkin / OpenTelemetry |
| AI (now / later) | Ollama (`nomic-embed-text`, `llama3.1`) → Azure OpenAI |
| Frontend | React + TypeScript |
| Deploy | Docker Compose → Kubernetes |
