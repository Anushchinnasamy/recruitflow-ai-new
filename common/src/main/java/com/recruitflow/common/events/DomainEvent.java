package com.recruitflow.common.events;

import java.time.Instant;

/**
 * Every Kafka event payload in the system implements this so consumers can log/trace
 * by correlationId regardless of which topic the event came from (see Phase 9d tracing).
 */
public sealed interface DomainEvent
    permits JobCreatedEvent, CandidateDiscoveredEvent, CandidateCreatedEvent,
        CandidateUpdatedEvent, EnrichmentRequestedEvent, MatchingCompletedEvent, DecisionMadeEvent,
        RankingFailedEvent, EnrichmentApprovalRequestedEvent, EnrichmentDecisionMadeEvent {

    String eventId();

    Instant occurredAt();

    String correlationId();
}
