package com.recruitflow.job.event;

import com.recruitflow.common.events.JobCreatedEvent;
import com.recruitflow.job.Job;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.MDC;
import com.recruitflow.common.outbox.OutboxEventPublisher;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class JobEventPublisher {

    public static final String JOB_CREATED_TOPIC = "job.created";

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectProvider<OutboxEventPublisher> outbox;
    private final boolean localMode;

    public JobEventPublisher(KafkaTemplate<String, Object> kafkaTemplate,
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

    public void publishCreated(Job job) {
        JobCreatedEvent event = new JobCreatedEvent(
            UUID.randomUUID().toString(),
            Instant.now(),
            MDC.get("correlationId"),
            job.getId().toString(),
            job.getStructured(),
            job.getCandidateThreshold()
        );
        // Keyed by jobId - design doc section 6: all events for one job land on the
        // same partition, ordered processing per job.
        send(JOB_CREATED_TOPIC, job.getId().toString(), event);
    }
}
