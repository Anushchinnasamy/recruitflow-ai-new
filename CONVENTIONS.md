# RecruitFlow AI — Conventions

Established in Phase 0. Keep this in sync as later phases add real code.

---

## Module layout

```
recruitflow-ai/                  parent aggregator POM (packaging=pom)
├── common/                      shared library — event DTOs, correlation-id filter,
│                                 global exception handler. No @SpringBootApplication,
│                                 not independently runnable.
├── eureka-server/                service registry (Phase 9a)
├── config-server/                centralized config, backed by ../config-repo (Phase 9b)
├── api-gateway/
├── ai-service/
├── candidate-service/
├── matching-service/
├── job-service/
├── enrichment-service/
├── workflow-service/
└── notification-service/
```

## Package structure

Each service uses `com.recruitflow.<short-name>` as its root package (not the full
service name — keeps imports shorter):

| Module | Root package |
|---|---|
| eureka-server | `com.recruitflow.eureka` |
| config-server | `com.recruitflow.config` |
| api-gateway | `com.recruitflow.gateway` |
| ai-service | `com.recruitflow.ai` |
| candidate-service | `com.recruitflow.candidate` |
| matching-service | `com.recruitflow.matching` |
| job-service | `com.recruitflow.job` |
| enrichment-service | `com.recruitflow.enrichment` |
| workflow-service | `com.recruitflow.workflow` |
| notification-service | `com.recruitflow.notification` |
| common | `com.recruitflow.common` |

Within a service, once business logic starts landing (Phase 1+), sub-package by concern,
not by layer-then-concern:

```
com.recruitflow.job
├── JobServiceApplication.java
├── controller/     (or web/)
├── service/
├── repository/
├── entity/
└── event/          (producers/consumers for this service's Kafka topics)
```

**Why sibling packages, not nested under `common`:** each service's `@SpringBootApplication`
only component-scans its own package and below by default. `common` classes are picked up
via a Spring Boot auto-configuration file
(`common/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`),
the same mechanism real Spring Boot starters use — not by forcing every service to widen
its `@ComponentScan`. This was verified live in Phase 0: booting job-service with only
`common` on the classpath (no manual scan config) correctly registered the correlation-id
filter and the global exception handler.

## Port map

The build plan's original scheme was 8080–8087 / 8761 / 8888, but this machine also runs
an unrelated project (`foodapp`, a separate microservices stack) persistently on nearly
that exact range — gateway on 8080, user-service on 8081, restaurant-service on 8082,
order-service on 8083, payment-service on 8084, delivery-service on 8085,
assistant-service on 8087, Eureka registry on 8761, Config Server on 8888. Rather than
touch another project's running processes, RecruitFlow AI shifted its whole range up by
1000 (`9` prefix instead of `8`) — same scheme, easy to remember, zero collisions.

| Service | Port | | Service | Port |
|---|---|---|---|---|
| API Gateway | 9080 | | Enrichment | 9085 |
| AI Service | 9081 | | Workflow | 9086 |
| Candidate | 9082 | | Notification | 9087 |
| Matching | 9083 | | Eureka (Phase 9a) | 9761 |
| Job | 9084 | | Config Server (Phase 9b) | 9888 |
| Zipkin (Phase 9d) | 9411 | | Postgres / Redis / Kafka | 5432 / 6379 / 9092 |

> Kafka's broker (9092) and controller (9093) listeners sit inside this same 9000-range —
> confirmed no clash since Kafka owns those two specific ports and no service is assigned
> to them.

> Enrichment Service (9085) has no REST endpoints and no Swagger UI - purely event-driven
> (Kafka consumer in, Kafka producer + external GitHub calls out) per its Phase 6 scope.
> `curl localhost:9085/anything` will 404 by design; that's not a sign it's down.

## Naming

- **Maven artifactId** = folder name = kebab-case service name (`job-service`).
- **Main class** = PascalCase service name + `Application` (`JobServiceApplication`).
- **`spring.application.name`** in each `application.yml` = the artifactId (used later for
  Eureka registration and log aggregation).
- **Kafka topics** = `<noun>.<past-tense-verb>`, all lowercase, matching the event catalog
  in the design doc exactly: `job.created`, `candidate.created`, `candidate.updated`,
  `candidate.discovered`, `enrichment.requested`, `matching.completed`, `decision.made`.
- **Event DTOs** in `common` = PascalCase + `Event` suffix, implemented as Java **records**
  (immutable, and Jackson serializes them natively) implementing the shared
  `com.recruitflow.common.events.DomainEvent` sealed interface, which carries
  `eventId` / `occurredAt` / `correlationId` on every payload.
- **Group ID**: `com.recruitflow` for every module.
- **Postgres database name** = `<service>_service` (snake_case), one DB per service
  (`candidate_service`, `matching_service`, ...) — physically one Postgres instance,
  logically database-per-service, matching the design doc's stated dev pragmatism.

## Patterns established in Phase 2 — apply to every future service

**Publish Kafka events only after the DB transaction commits.** Publishing inside an
`@Transactional` method races the commit: if the transaction rolls back after the Kafka
send, consumers get an event for data that was never actually persisted (the "dual write"
problem). `CandidateService.afterCommit(Runnable)` defers the actual
`KafkaTemplate.send()` via `TransactionSynchronizationManager.registerSynchronization`
until `afterCommit()` fires. Copy this pattern (or extract it to `common` once a third
service needs it) rather than calling the event publisher directly inside a
`@Transactional` method.

**Set entity timestamps in application code, not `@PrePersist`/`@PreUpdate`.**
Those JPA callbacks fire at flush/commit time - for a `@Transactional` service method
that's when the method *returns*, which is after the response DTO has already been built
from the in-memory entity. Set `createdAt`/`updatedAt` directly in the constructor and in
any `update()`-style method instead, so the value the caller reads back is always correct
immediately. (Caught live in Phase 2: the create/update API responses were returning
`null` / stale timestamps until this was fixed.)

**Unique constraint violations are a 409, not a 500 or 400.** `common`'s
`GlobalExceptionHandler` now catches `DataIntegrityViolationException` and returns 409
with the root-cause DB message. Any future service with its own unique constraint (e.g.
Workflow's decision uniqueness, if that ends up modeled that way) gets this for free.

## Patterns established in Phase 3 — apply to every future service

**Not every service needs JPA/Hibernate.** Matching Service uses plain `JdbcTemplate` for
`candidate_vector`, not Spring Data JPA - Hibernate has no native mapping for pgvector's
`vector` type or the `<=>` operator, and a table with exactly two operations (upsert,
top-K search) reads more naturally as raw SQL anyway. Default to JPA for relational
entities (Candidate Service's model), but don't force it where the data/access pattern
doesn't fit.

**Schema Hibernate can't express needs Flyway, not `ddl-auto`.** `vector(768)` columns and
HNSW indexes are beyond what `ddl-auto=update` can generate. Matching Service's schema
lives in `src/main/resources/db/migration/V1__*.sql` instead. Worth adopting generally -
Candidate Service's `ddl-auto=update` is still flagged as a known simplification.

**A brand-new Kafka consumer group with `auto-offset-reset=earliest` replays the entire
topic history on first startup**, not just new messages. Observed live: starting
matching-service for the first time replayed all 51 `candidate.created` events from
Phase 2 testing, racing with a manual `/backfill` call for the same candidates. Harmless
here because the vector upsert is idempotent either way - but worth knowing before it
surprises you on a service where duplicate processing isn't free (e.g. Notification
Service, once built - don't let a topic replay re-send real emails).

**Sync calls to other services propagate the correlation-id header explicitly.**
`AiServiceClient` reads `MDC.get(CorrelationIdFilter.MDC_KEY)` and sets
`X-Correlation-Id` on its outbound request, so a chain like Gateway → Matching → AI
Service shares one correlation id end-to-end. Kafka-side propagation (headers on
produced/consumed records) is still Phase 9d work - this only covers the REST leg.

## Patterns established in Phase 4 — apply to every future service

**Business prompts live in the calling service, never in AI Service.** Job Service's
`JdParsePrompt` builds the actual JD-extraction prompt text; AI Service only ever sees
"give me JSON back for this prompt," never JD- or scoring-specific logic. Matching
Service's future RAG-ranking prompt (Phase 5) should follow the same split.

**`format=json` guarantees syntactically valid JSON, not your schema.** AI Service's
`/completions/json` forces Ollama to emit parseable JSON, but nothing enforces which
keys or types come back - that's on the prompt (explicit key list, explicit type per
key) and, if it matters enough, validation on the response. Phase 4 skipped response
validation deliberately (simple prompt, small model, tested well in practice - see DoD
notes) but don't assume that holds for a more complex extraction shape later.

**202 Accepted + a `PROCESSING` status field is the shape for "accepted now, real work
continues async."** The synchronous part of the request (LLM parse, DB save, Kafka
publish) really did complete before responding - 202 isn't "nothing happened yet," it's
"the *overall workflow* isn't done." `Location` header points at the new resource
(`GET /jobs/{id}`) same as a 201 would.

## Patterns established in Phase 5 — apply to every future service

**`AfterCommit` (the dual-write fix from Phase 2) is now shared, in `common`.** Three
services needed the identical few lines (Candidate, Job, Matching) - extracted to
`com.recruitflow.common.transaction.AfterCommit.run(Runnable)` exactly as flagged back
in Phase 2's notes. All three services now call the shared version; don't reintroduce a
local copy in a new service.

**Status owned by another service's DB gets updated via that service reacting to its own
consumed event, never a direct write.** Matching Service ranks and decides a job is
done, but `Job.status` lives in Job Service's DB (database-per-service). Matching
publishes `matching.completed`; Job Service's own `MatchingCompletedListener` consumes
it and calls `job.markReady()`. If a future service needs to react similarly to another
service's state change, this is the shape - never reach into another service's schema.

**A shared event DTO can and should grow when a real consumer need shows up.**
`JobCreatedEvent` only had `{jobId, structuredJD}` until Matching's threshold check
needed `candidateThreshold` too - added directly to the record. Cheap because there's no
schema registry to coordinate, just a recompile of `common` and its consumers - exactly
the tradeoff the build plan calls out for the shared-events approach.

**A service's "minimal fields" can grow too, once a real need shows up.** Phase 3 kept
`candidate_vector` to `{candidateId, embedding}`. Phase 5's RAG loop needed the
candidate's profile text to build a scoring prompt, and re-fetching it from Candidate
Service per candidate on every ranking run would be chatty - so a `structured jsonb`
column was added instead, populated from the same `candidate.created` event payload
that was already flowing through. Same idea as the event-DTO growth above: minimal-by-default, extend deliberately when a concrete need appears, not speculatively upfront.

**Long-running dev service instances can go stale when a shared module they depend on
gets rebuilt underneath them.** Hit live in this phase: `candidate-service` had been
running since Phase 2 while `common` was rebuilt several times; it threw
`ClassNotFoundException` on a class it had simply never needed to load before, because
its classpath referenced a `common-*.jar` file that had since been replaced on disk.
Not an application bug - just restart a long-lived service after rebuilding a shared
dependency it uses, don't assume "still responding to health checks" means "running
consistent code."

**Two-phase writes: slow external calls first, then a short DB transaction.**
`RankingService.rankJob()` makes all its AI Service calls (one per candidate, each a
real network round-trip) *before* opening any transaction; `saveMatches()` is a small,
separate `@Transactional` method that only does the actual DB writes plus the
`AfterCommit`-deferred Kafka publish. Never hold a DB transaction open across a slow
external call.

**Two independent judgment layers can legitimately disagree, and that's not a bug.**
The AI's own free-text `concerns` field is a subjective LLM read; `exceptionReason` is a
separate deterministic rule engine that never touches the LLM. Observed live: the AI
flagged "location mismatch" as a concern for a candidate on a JD that Matching's own
rule correctly did *not* flag for location (the JD itself was remote, and the rule
explicitly never flags a mismatch against a remote posting). Two honest, independently-arrived-at opinions - exactly the point of layering deterministic rules on top of AI
output rather than trusting the model's judgment alone.

## Patterns established in Phase 6 — apply to every future service

**A "waiting on an external event" job gets two independent resume paths, not one.**
`awaiting_enrichment` is checked (a) every time a new candidate arrives
(`CandidateCreatedListener` → `RankingService.tryResumeAwaitingJobs()` - the new arrival
might be exactly what was missing) and (b) on a schedule (`EnrichmentTimeoutChecker`,
every 30s, timeout 2min for demo testability). Never rely on only the "happy path"
trigger for state that's supposed to resolve eventually - always pair it with a
timeout/sweep as the forward-recovery fallback (design doc section 4: sagas favor
forward recovery over rollback).

**Idempotent dedup composes correctly across a whole saga, not just one hop.**
Verified live: the same mock candidate (`mock-001`) got sourced by two different
enrichment runs for two different jobs; Candidate Service's `(source, external_ref)`
check correctly no-op'd the second one, no duplicate candidate, no duplicate
`candidate.created`, no extra work downstream. Each service's own idempotency (Enrichment
doesn't dedup, Candidate does via the unique constraint, Matching's vector upsert is
idempotent, Matching's match save is idempotent) adds up to the whole saga being safe to
partially replay, without any single service having to reason about the others.

**An external API integration should degrade to a fallback, not fail the whole flow.**
`GitHubClient`/`EnrichmentService` catch GitHub failures (rate limit, network, bad
response) and fall back to the mock source rather than propagating the exception into
the Kafka listener - a failed external call becomes "fewer candidates found," not a
stuck/retried message. Same spirit as Resilience4j's fallback pattern (formally arriving
Phase 9e), applied by hand here since only one external dependency is involved.

**LLMs will confidently make up specifics for data that isn't there.** Observed live:
RAG-scoring a candidate whose `structured` profile was empty (the orphaned Phase 2 test
row - see Phase 5's notes), the model didn't say "no information available" - it
invented a plausible-sounding "3 years of Rust experience" from nothing. Worth knowing
before trusting AI-generated reasoning text as ground truth anywhere in this system;
another concrete argument for the deterministic exception-rule layer existing at all.

## Patterns established in Phase 7 — apply to every future service

**Slow, event-triggered work needs to run off the Kafka listener thread - not just
"eventually," off it from the start.** `DecisionMadeListener` → `RankingService` →
(async) `FeedbackRescoreExecutor` for a REJECTED decision. Discovered live: an early
version ran the re-score loop synchronously inside the listener callback. Two real
problems, not hypothetical ones: (1) Kafka's `max.poll.interval.ms` (default 300000ms)
bounds the time between `poll()` calls - a slow synchronous handler risks a
consumer-group rebalance mid-processing; (2) on this machine, that synchronous loop
(78 candidates) crashed the matching-service JVM under memory pressure before
processing a single one, running 6 services + Postgres + Kafka + a local LLM on 8GB
RAM. Fixed by moving the work to a separate `@Async`-annotated bean.

**`@Async` (like `@Transactional`) only applies through a real Spring proxy call.**
Calling an `@Async` method via `this.method()` - including from inside
`AfterCommit.run(() -> someMethod())` - silently runs synchronously, no error, no
warning. It has to be a genuine cross-bean call (inject the bean, call its method) for
the proxy to intercept it. Same self-invocation gotcha as `@Transactional` from Phase 2;
now confirmed to apply to `@Async` too.

**Bound the blast radius of reactive fan-out work with an explicit cap, not just a hope
that inputs stay small.** `matching.feedback.max-rescore-candidates` (10) exists because
"re-score every pending candidate on this job" turned out to mean 78 real AI Service
calls from a single HR click, on a memory-constrained dev machine. A cap is an honest,
statable tradeoff ("re-score at most N, log when the cap trims the set") - unbounded
fan-out from one event is a red flag worth catching in review, not just in production.

**A cross-service write needs the calling service to resolve foreign IDs via a sync call
first.** `POST /matches/{id}/approve` needed `Matching Service`'s `GET /matches/{id}`
(added this phase) to learn the match's `jobId`/`candidateId` before Workflow Service
could record a meaningful decision or audit entry - it doesn't own that data
(database-per-service). Same "query = sync" rule as everywhere else in this system, just
now on the *write* path of another service instead of a read-only lookup.

**A response DTO needs to expose the resource's own id if callers will ever need to
reference it in a later call.** `MatchResponse` didn't include `id` until Workflow
Service needed to call `/matches/{id}/approve` and there was no way to discover which id
to use from `GET /jobs/{id}/matches`. Worth checking for on any DTO whose resource might
become the target of a later write.

**Enum/entity naming collisions across module boundaries are worth resolving with a
different entity name, not a fully-qualified reference everywhere.** Workflow Service's
decision-record entity is `MatchDecision`, not `Decision` - `common`'s shared
`Decision` enum (APPROVED/REJECTED/INFO_REQUESTED) already owns that name, and importing
both under the same simple name would mean qualifying one everywhere it's used.

## Patterns established in Phase 7a — apply to every future service

**A shared module used by every service needs a hard rule about what never goes in it,
not just what does.** `common`'s pom.xml explicitly documents: never
`spring-boot-starter-security` (its autoconfiguration locks down *every* endpoint the
moment it's on a classpath - would silently break AI Service, Matching, Candidate,
Enrichment, Gateway, none of which should require auth). `spring-security-core` alone
(pure types, no autoconfiguration trigger) is fine and lives there for
`JwtService`/`AccessDeniedException` handling. Verified live after adding it: all four
unauthenticated services still respond with no token needed - the actual regression
check, not just the reasoning about why it should be safe.

**`@PreAuthorize`'s `AccessDeniedException` is thrown *inside* the controller method, not
at the servlet-filter level - it needs an MVC-layer handler, not (only) a
`SecurityFilterChain`-level one.** Discovered live: the app returned 500 instead of 403
for a wrong-role request, because `common`'s own `@ExceptionHandler(Exception.class)`
catch-all was intercepting the `AccessDeniedException` before it ever reached Spring
Security's `ExceptionTranslationFilter`/`AccessDeniedHandler` (that filter only sees
exceptions that escape the whole servlet dispatch, and MVC's own exception resolution
runs first). Fixed with a specific `@ExceptionHandler(AccessDeniedException.class)` in
`GlobalExceptionHandler`, mapped to 403. The `SecurityFilterChain`-level
`AccessDeniedHandler` (`JsonAccessDeniedHandler` in each service) is still correctly
configured for URL-pattern-based denials - just not what actually catches
`@PreAuthorize` failures in this app, since every role check here is method-level.

**The authenticated principal is the only trustworthy source for "who did this" - never
a client-supplied field, even after auth exists.** `DecisionRequest` had an `actor`
field pre-Phase-7a (a stated placeholder, per the addendum). Removed once real auth
landed: `WorkflowService.decide()` now reads
`SecurityContextHolder.getContext().getAuthentication().getName()` - trusting a request
body field for identity would make the whole authentication system pointless.

**The "who registers the first admin" bootstrap problem is a one-time startup seed, not
a special case in the register endpoint.** `/auth/register` is unconditionally
ADMIN-only; `AdminBootstrap` (an `ApplicationRunner`) seeds a configurable default admin
only when the users table is empty. A "register succeeds unauthenticated if no users
exist yet" branch in the endpoint itself would be a permanent, easy-to-misuse backdoor
disguised as a one-time bootstrap.

**A documented, un-implemented scope gap is better than silently ignoring part of a
spec.** The addendum's endpoint-protection table says "GET /jobs/{id}/audit: HR (own
jobs), ADMIN (all)" - only the ADMIN-vs-HR role split is enforced; per-job ownership
isn't, because `Job` (Job Service) has no "posted by" field and wiring one through would
mean extending Job's schema and propagating owner identity through `job.created`,
well beyond Phase 7a's stated scope. Said explicitly in `AuditController`'s class
comment rather than silently building the simpler version and calling it done.

## Patterns established in Phase 8 — apply to every future service

**A brand-new Kafka consumer group must not use `auto-offset-reset=earliest` if
duplicate processing isn't free.** Flagged as a risk back in Phase 3's notes and it
finally landed here: Notification Service's consumer group is new, but
`matching.completed`/`decision.made` have months of real test history on those topics.
`earliest` would replay all of it on first boot and fire real emails for stale test
data. Set to `latest` instead - only events from this service's first startup onward
are ever notified on. Worth checking for on any future consumer of a topic that already
has production-like history.

**A shared event DTO can grow mid-phase, same as Phase 5's rule, the moment a real
gap shows up.** `DecisionMadeEvent` only carried `{matchId, decision}` through Phase 7 -
Workflow Service resolved everything else itself. Notification Service's
INFO_REQUESTED email needed the actual `hrNotes` text, and it's not exposed by any
endpoint (it lives only in Workflow Service's own `MatchDecision` row) - so it was added
directly to the record rather than inventing a new sync endpoint just to fetch it back.

**Not every notification type in a spec has a real event to hook yet - say so, don't
half-build it.** The addendum's ENRICHMENT_FAILED type has no source: Matching
Service's saga (Phase 6) only has a forward-recovery timeout path that still publishes
a normal `matching.completed`, never a distinct "gave up" event. Wiring that up would
mean extending Matching Service's own saga logic - out of scope for a notification
service. Left out of `NotificationType` entirely rather than defined-but-dead, same
spirit as the Phase 7a audit-ownership gap.

**Real send vs. logged-only is a field on the DTO crossing the service boundary, not a
duplicated enum.** Candidate Service's `CandidateSource` enum isn't shared via
`common`; Notification Service's `CandidateSummary.source` is a plain `String` compared
against `"INTERNAL"`. A future rename on the source side fails this check closed
(treated as non-consenting → simulated, never silently-real) - the safe direction for
an unrecognized value.

**A slow retry loop with real backoff sleeps belongs in the same `@Async`-via-separate-bean
shape as Phase 7's `FeedbackRescoreExecutor`, not inline in the Kafka listener.**
`EmailDispatcher.sendReal()` blocks its own thread across up to `max-attempts` SMTP
round-trips plus backoff; splitting it into its own bean (called from
`NotificationOrchestrator`, a genuine cross-bean call) keeps that off the Kafka listener
thread for the same `max.poll.interval.ms` reason as before.

**Cross-service GETs added for a new consumer stay unauthenticated, matching every other
internal query in this system.** `GET /users` (Workflow Service) exists solely so
Notification Service can resolve the HR/ADMIN roster - same shape and same
`permitAll()` treatment as `MatchingServiceClient`'s `GET /matches/{id}` or
`CandidateServiceClient`'s `GET /candidates`. No gateway yet (Phase 9c) to centralize
this, so each of these stays a plain open internal endpoint by design, not an oversight.

**Postgres database name still follows `<service>_service`, not `<service>_service_db`
- worth double-checking on a shared Postgres instance.** This machine also runs an
unrelated project's DBs (`notification_service_db` among them, from `foodapp`) -
`notification_service` (no `_db` suffix) is the correct one for this project, created
by hand once since nothing auto-creates the database itself (only its tables, via
`ddl-auto=update`).

## Infra deviations from the docs (Windows-native specifics)

The build plan was written infra-agnostic; these are the concrete choices made for this
machine, native, no Docker:

| Infra | Choice | Why |
|---|---|---|
| JDK | Temurin 17, set as **system default** (`JAVA_HOME` + PATH) | Spring Boot 3.2 baseline; the machine also has JDK 25 installed but that's now secondary in PATH order. |
| Redis | **Memurai Developer** (native Windows service, port 6379) | Redis Ltd ships no native Windows build at all. Memurai is Redis-protocol-compatible; `memurai-cli.exe` at `C:\Program Files\Memurai\` works as a drop-in for `redis-cli`. |
| Kafka | 4.3.1, KRaft mode (`process.roles=broker,controller`, no Zookeeper), installed at `C:\kafka` | Kept at a short root path — Kafka's Windows `.bat` scripts and log segment filenames break under long paths. `log.dirs` repointed to `C:/kafka/data`. |
| PostgreSQL | v18 (already installed) + **pgvector 0.8.6 built from source** via MSVC Build Tools (`nmake /f Makefile.win`) | No prebuilt pgvector binary exists for Windows; the machine already had VS Build Tools + C++ workload installed, so a source build was the natural native option. |
| Ollama models | Kept **`embeddinggemma`** (768-dim embeddings) + **`qwen2.5:3b`** (completions) instead of the docs' `nomic-embed-text` / `llama3.1` | Already pulled, `embeddinggemma` matches the `vector(768)` schema the design doc specifies, and disk space on this machine is tight. **AI Service (Phase 1) must call these two model names**, not the ones written in the docs. |

## Running infra locally (Phase 0 state)

- PostgreSQL, Memurai (Redis) run as native Windows **services** — start automatically.
- Kafka does **not** run as a service yet — start manually each session:
  ```
  cd C:\kafka
  .\bin\windows\kafka-server-start.bat .\config\server.properties
  ```
- Ollama runs as a background tray app — already up.
