package com.recruitflow.common.events;

import java.time.Instant;
import java.util.List;

/**
 * Published by Matching Service instead of going straight to external sourcing when
 * the internal candidate pool doesn't meet a job's threshold (see
 * EnrichmentApprovalRequestedEvent vs. the older auto-fire EnrichmentRequestedEvent,
 * which now only fires after HR/admin approval - see RankingService). Consumed by
 * Notification Service to alert HR/admin that a job needs a decision before Enrichment
 * Service is allowed to call out to GitHub.
 */
public record EnrichmentApprovalRequestedEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String jobId,
    List<String> skills,
    int deficit
) implements DomainEvent {
}
