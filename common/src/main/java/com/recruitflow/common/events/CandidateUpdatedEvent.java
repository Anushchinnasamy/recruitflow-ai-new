package com.recruitflow.common.events;

import java.time.Instant;
import java.util.Map;

/**
 * Published by Candidate Service on update. Consumed by Matching Service to re-embed
 * and refresh its copy of the vector. Same idempotent-upsert-by-candidateId rule as
 * CandidateCreatedEvent applies.
 */
public record CandidateUpdatedEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String candidateId,
    Map<String, Object> profile
) implements DomainEvent {
}
