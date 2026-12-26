package com.recruitflow.common.events;

import java.time.Instant;

/**
 * Published by Matching Service when a job.created record's Kafka retries are
 * exhausted (e.g. AI Service down long enough to trip the circuit breaker across every
 * retry attempt) - the alternative is the message getting dropped by the default error
 * handler with nothing but a log line, leaving the job stuck in PROCESSING forever with
 * no visible signal. Consumed by Job Service to flip status to FAILED so this is
 * visible in the UI instead of silent.
 */
public record RankingFailedEvent(
    String eventId,
    Instant occurredAt,
    String correlationId,
    String jobId,
    String reason
) implements DomainEvent {
}
