package com.recruitflow.common.events;

import java.time.Instant;
import java.util.Map;

/**
 * Published by Candidate Service on create. Consumed by Matching Service, which embeds
 * the profile and stores the vector - the eventual-consistency link described in
 * design doc section 5. Consumers must upsert by candidateId; the same event may arrive twice.
 */
public record CandidateCreatedEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String candidateId,
    Map<String, Object> profile
) implements DomainEvent {
}
