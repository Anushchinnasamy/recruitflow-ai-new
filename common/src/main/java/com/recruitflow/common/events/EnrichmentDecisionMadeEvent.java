package com.recruitflow.common.events;

import java.time.Instant;

/**
 * Published by Workflow Service after HR/admin approves or declines external sourcing
 * for a job (the approval gate in front of EnrichmentRequestedEvent). Consumed by
 * Matching Service: APPROVED resumes the parked job by publishing the existing
 * enrichment.requested event unchanged; DECLINED ranks immediately with whatever's in
 * the internal pool right now (the same forward-recovery path the enrichment timeout
 * already uses).
 */
public record EnrichmentDecisionMadeEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String jobId,
    EnrichmentDecision decision,
    String actor
) implements DomainEvent {
}
