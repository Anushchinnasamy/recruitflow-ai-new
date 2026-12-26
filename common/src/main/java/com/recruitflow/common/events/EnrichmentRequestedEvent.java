package com.recruitflow.common.events;

import java.time.Instant;
import java.util.List;

/**
 * Published by Matching Service when the internal candidate pool doesn't meet a job's
 * threshold. Consumed by Enrichment Service to go source external candidates (Phase 6).
 */
public record EnrichmentRequestedEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String jobId,
    List<String> skills,
    int deficit
) implements DomainEvent {
}
