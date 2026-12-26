package com.recruitflow.common.events;

import java.time.Instant;

/**
 * Published by Workflow Service after HR approves/rejects/requests-info on a match.
 * Consumed by Notification Service (email the candidate) and optionally Matching
 * Service (feedback re-rank of remaining PENDING candidates).
 *
 * hrNotes grew onto this record in Phase 8, same as JobCreatedEvent's
 * candidateThreshold did in Phase 5 (CONVENTIONS.md: "a shared event DTO can and
 * should grow when a real consumer need shows up") - Notification Service's
 * INFO_REQUESTED email needs the actual note text, and there's no other endpoint that
 * exposes it (it lives only in Workflow Service's own MatchDecision row).
 */
public record DecisionMadeEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String matchId,
    Decision decision,
    String hrNotes
) implements DomainEvent {
}
