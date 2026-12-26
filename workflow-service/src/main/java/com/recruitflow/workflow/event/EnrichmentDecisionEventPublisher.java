package com.recruitflow.workflow.event;

import com.recruitflow.common.events.EnrichmentDecision;
import com.recruitflow.common.events.EnrichmentDecisionMadeEvent;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.MDC;
import com.recruitflow.common.outbox.OutboxEventPublisher;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class EnrichmentDecisionEventPublisher {

    public static final String ENRICHMENT_DECISION_MADE_TOPIC = "enrichment.decision.made";

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectProvider<OutboxEventPublisher> outbox;
    private final boolean localMode;

    public EnrichmentDecisionEventPublisher(KafkaTemplate<String, Object> kafkaTemplate,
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

    public void publish(UUID jobId, EnrichmentDecision decision, String actor) {
        EnrichmentDecisionMadeEvent event = new EnrichmentDecisionMadeEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            jobId.toString(),
            decision,
            actor
        );
        send(ENRICHMENT_DECISION_MADE_TOPIC, jobId.toString(), event);
    }
}
