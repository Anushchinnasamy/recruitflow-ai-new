package com.recruitflow.enrichment.event;

import com.recruitflow.common.events.CandidateDiscoveredEvent;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.slf4j.MDC;
import com.recruitflow.common.outbox.OutboxEventPublisher;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class CandidateDiscoveredPublisher {

    public static final String CANDIDATE_DISCOVERED_TOPIC = "candidate.discovered";

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectProvider<OutboxEventPublisher> outbox;
    private final boolean localMode;

    public CandidateDiscoveredPublisher(KafkaTemplate<String, Object> kafkaTemplate,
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

    public void publish(Map<String, Object> profile) {
        CandidateDiscoveredEvent event = new CandidateDiscoveredEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            profile
        );
        // No natural per-candidate key here (they don't have an id yet - Candidate
        // Service assigns one on persist), so this publishes unkeyed / round-robin
        // across partitions. Fine at 1 partition; revisit if this topic ever needs more.
        send(CANDIDATE_DISCOVERED_TOPIC, null, event);
    }
}
