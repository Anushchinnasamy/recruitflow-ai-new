package com.recruitflow.common.events;

import java.time.Instant;
import java.util.Map;

/**
 * Published by Enrichment Service after sourcing an external candidate (GitHub, mock DB).
 * Consumed by Candidate Service, which persists it and re-publishes candidate.created.
 */
public record CandidateDiscoveredEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    Map<String, Object> profile
) implements DomainEvent {
}
