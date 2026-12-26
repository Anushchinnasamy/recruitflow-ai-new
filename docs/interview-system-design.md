# RecruitFlow AI — Interview System Design Notes

## Honest phrasing (use this)
"RecruitFlow is designed for Kafka/Redis-scale architecture, with the patterns implemented
locally behind abstractions: a database transactional outbox + in-process async events
instead of a Kafka broker, and in-memory/Caffeine cache + rate limiting instead of Redis.
The live/local runtime does not require Kafka or Redis. Swapping in Kafka/Redis is a
profile/config change at the publisher/cache seams, not a redesign."

Do NOT claim the live runtime uses Kafka or Redis.

## Kafka transactional outbox design
Problem: job created in DB, then publish `job.created` — if process crashes between
commit and publish, matching never runs; if publish first, phantom events for rolled-back jobs.
Solution: write domain row + outbox row in one local transaction. A poller/CDC relay reads
unpublished outbox rows, publishes to Kafka topic keyed by jobId (ordering per job),
marks published. Consumers are idempotent (dedupe by eventId / unique match constraint),
use consumer groups per service, retries with backoff + dead-letter topic for poison events.
Events: job.created, candidate.created, matching.completed, enrichment.requested,
decision.made. Schema versioning via event type + version field, backward-compatible changes.
Local implementation: same outbox table + poller dispatching to in-process @Async listeners.
Scale path: enable `kafka` profile, relay publishes to broker, listeners become
@KafkaListener with same handler logic; add Schema Registry/Avro when multiple teams own events.

## Redis caching / rate-limit design
Cache-aside for read-heavy data: candidate embeddings (long TTL), job details, match lists
(short TTL, invalidate on decision). Keys namespaced `rf:{service}:{entity}:{id}`, TTL +
jitter to avoid stampede, negative caching for missing candidates.
Rate limiting: token bucket per user/IP at gateway (Redis Lua script for atomic
check-and-decrement across gateway replicas; local in-memory bucket per instance).
Also: distributed locks (Redisson) only where DB constraints cannot enforce uniqueness;
prefer DB unique constraints + optimistic locking first.
Local implementation: Caffeine/in-memory cache + in-memory token bucket behind same interfaces.
Scale path: enable `redis` profile, point cache/rate-limit beans at Redis/Upstash.

## Tradeoffs
- In-process events: zero infra, simple local/demo, but no cross-instance delivery,
  no replay, backpressure limited to thread pool + outbox polling interval.
- Kafka: durable replay, independent consumer scaling, ordering per key; cost is broker
  ops, schema governance, exactly-once is really at-least-once + idempotency.
- In-memory cache: fastest, no network; per-instance inconsistency, lost on restart.
- Redis: shared cache/rate-limit across replicas; network hop, eviction policy tuning,
  cache invalidation complexity.
- pgvector in Postgres/Supabase: one datastore, transactional consistency with matches;
  dedicated vector DB only when corpus/QPS outgrows Postgres indexes (IVFFlat/HNSW).

## Scaling roadmap
1. Stateless services behind gateway, horizontal replicas; DB connection pooling (Supabase pooler).
2. Enable Kafka profile for event backbone; partition by jobId/candidateId.
3. Enable Redis profile for shared cache + gateway rate limiting.
4. pgvector HNSW index, read replicas for candidate search.
5. Gemini API for LLM/embedding with local deterministic fallback; queue AI scoring,
   circuit breaker + bulkhead around AI calls, cache embeddings by content hash.
