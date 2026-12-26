package com.recruitflow.common.events;

import java.time.Instant;

/**
 * Published by Matching Service once RAG ranking finishes for a job. Consumed by
 * Notification Service (tell HR) and Workflow Service (shortlist ready for review).
 */
public record MatchingCompletedEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String jobId
) implements DomainEvent {
}
