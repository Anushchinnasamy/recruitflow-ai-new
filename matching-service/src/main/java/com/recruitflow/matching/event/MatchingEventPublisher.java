package com.recruitflow.matching.event;

import com.recruitflow.common.events.EnrichmentApprovalRequestedEvent;
import com.recruitflow.common.events.EnrichmentRequestedEvent;
import com.recruitflow.common.events.MatchingCompletedEvent;
import com.recruitflow.common.events.RankingFailedEvent;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.MDC;
import com.recruitflow.common.outbox.OutboxEventPublisher;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class MatchingEventPublisher {

    public static final String ENRICHMENT_APPROVAL_REQUESTED_TOPIC = "enrichment.approval.requested";
    public static final String ENRICHMENT_REQUESTED_TOPIC = "enrichment.requested";
    public static final String MATCHING_COMPLETED_TOPIC = "matching.completed";
    public static final String RANKING_FAILED_TOPIC = "ranking.failed";

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectProvider<OutboxEventPublisher> outbox;
    private final boolean localMode;

    public MatchingEventPublisher(KafkaTemplate<String, Object> kafkaTemplate,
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

    /**
     * The gate in front of external sourcing: fired instead of enrichmentRequested
     * when the internal pool is short. Enrichment Service never sees this one -
     * Notification Service alerts HR/admin, who approve or decline via Workflow
     * Service, which is what actually triggers publishEnrichmentRequested below.
     */
    public void publishEnrichmentApprovalRequested(UUID jobId, List<String> skills, int deficit) {
        EnrichmentApprovalRequestedEvent event = new EnrichmentApprovalRequestedEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            jobId.toString(),
            skills,
            deficit
        );
        send(ENRICHMENT_APPROVAL_REQUESTED_TOPIC, jobId.toString(), event);
    }

    /** Consumed by Enrichment Service - now only fires after HR/admin approval, see EnrichmentDecisionListener. */
    public void publishEnrichmentRequested(UUID jobId, List<String> skills, int deficit) {
        EnrichmentRequestedEvent event = new EnrichmentRequestedEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            jobId.toString(),
            skills,
            deficit
        );
        send(ENRICHMENT_REQUESTED_TOPIC, jobId.toString(), event);
    }

    public void publishMatchingCompleted(UUID jobId) {
        MatchingCompletedEvent event = new MatchingCompletedEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            jobId.toString()
        );
        send(MATCHING_COMPLETED_TOPIC, jobId.toString(), event);
    }

    /** Called from RankingFailureRecoverer, outside any listener transaction - see its class comment. */
    public void publishRankingFailed(UUID jobId, String reason) {
        RankingFailedEvent event = new RankingFailedEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            jobId.toString(),
            reason
        );
        send(RANKING_FAILED_TOPIC, jobId.toString(), event);
    }
}
