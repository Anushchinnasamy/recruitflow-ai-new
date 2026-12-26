package com.recruitflow.common.events;

import java.time.Instant;
import java.util.Map;

/**
 * Published by Job Service after LLM-parsing a raw JD. Consumed by Matching Service
 * to kick off vector search (Phase 3/5).
 *
 * candidateThreshold was added in Phase 5: Matching's threshold check (design doc
 * section 4 step 2) needs it, and the event catalog originally only specified
 * {jobId, structuredJD}. Extending a shared event DTO as a real consumer need emerges
 * is exactly the cheap-evolution tradeoff the build plan calls out for the shared
 * `common` events module - no schema registry migration to coordinate, just recompile.
 */
public record JobCreatedEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String jobId,
    Map<String, Object> structuredJD,
    int candidateThreshold
) implements DomainEvent {
}
