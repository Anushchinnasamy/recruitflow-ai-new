package com.recruitflow.candidate.event;

import com.recruitflow.candidate.Candidate;
import com.recruitflow.common.events.CandidateCreatedEvent;
import com.recruitflow.common.events.CandidateUpdatedEvent;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.MDC;
import com.recruitflow.common.outbox.OutboxEventPublisher;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class CandidateEventPublisher {

    public static final String CANDIDATE_CREATED_TOPIC = "candidate.created";
    public static final String CANDIDATE_UPDATED_TOPIC = "candidate.updated";

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectProvider<OutboxEventPublisher> outbox;
    private final boolean localMode;

    public CandidateEventPublisher(KafkaTemplate<String, Object> kafkaTemplate,
              ObjectProvider<OutboxEventPublisher> outbox,
              @Value("${recruitflow.events.mode:local}") String eventsMode) {
        this.kafkaTemplate = kafkaTemplate;
        this.outbox = outbox;
        this.localMode = !"kafka".equalsIgnoreCase(eventsMode);
    }

    /**
     * Transport seam: local mode (default) writes to the DB outbox + in-process
     * handlers - no Kafka broker. The optional `infra` profile flips
     * recruitflow.events.mode=kafka and this same call publishes to Kafka.
     * Designed for Kafka; the live/local runtime does not use a broker.
     */
    private void send(String topic, String key, Object event) {
        if (localMode) {
            outbox.getObject().publish(topic, key, event);
        } else if (key != null) {
            kafkaTemplate.send(topic, key, event);
        } else {
            kafkaTemplate.send(topic, event);
        }
    }

    public void publishCreated(Candidate candidate) {
        CandidateCreatedEvent event = new CandidateCreatedEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            candidate.getId().toString(),
            candidate.getStructured()
        );
        // Keyed by candidateId so every event for one candidate lands on the same
        // partition - ordering matters once Matching Service consumes created+updated.
        send(CANDIDATE_CREATED_TOPIC, candidate.getId().toString(), event);
    }

    public void publishUpdated(Candidate candidate) {
        CandidateUpdatedEvent event = new CandidateUpdatedEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            candidate.getId().toString(),
            candidate.getStructured()
        );
        send(CANDIDATE_UPDATED_TOPIC, candidate.getId().toString(), event);
    }
}
