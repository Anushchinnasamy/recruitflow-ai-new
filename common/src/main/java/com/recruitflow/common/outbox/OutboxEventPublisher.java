package com.recruitflow.common.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Local no-infra transport seam. Designed for Kafka, implemented locally with a
 * database transactional outbox: the event row lands in the same Postgres database
 * (same local transaction when the caller is transactional), and each consumer
 * service's {@link OutboxPoller} dispatches it to the same handler method the
 * @KafkaListener would call under the optional `infra` profile.
 *
 * The live/local runtime does not use a Kafka broker. See
 * docs/interview-system-design.md for the honest phrasing and scale path.
 */
public class OutboxEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(OutboxEventPublisher.class);

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher springEvents;

    public OutboxEventPublisher(JdbcTemplate jdbc, ObjectMapper objectMapper,
                                ApplicationEventPublisher springEvents) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.springEvents = springEvents;
        ensureTables(jdbc);
    }

    static void ensureTables(JdbcTemplate jdbc) {
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS event_outbox (
                id UUID PRIMARY KEY,
                topic TEXT NOT NULL,
                event_key TEXT,
                event_type TEXT NOT NULL,
                payload JSONB NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )""");
        jdbc.execute("CREATE INDEX IF NOT EXISTS event_outbox_topic_created_idx ON event_outbox (topic, created_at)");
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS event_delivery (
                outbox_id UUID NOT NULL,
                consumer TEXT NOT NULL,
                status TEXT NOT NULL,
                attempts INT NOT NULL DEFAULT 0,
                last_error TEXT,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                PRIMARY KEY (outbox_id, consumer)
            )""");
    }

    public void publish(String topic, String key, Object event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            jdbc.update(
                "INSERT INTO event_outbox (id, topic, event_key, event_type, payload) VALUES (?, ?, ?, ?, ?::jsonb)",
                UUID.randomUUID(), topic, key, event.getClass().getName(), payload);
            springEvents.publishEvent(new LocalDomainEvent(topic, key, event));
            log.info("outbox published topic={} key={} (local mode, no Kafka broker)", topic, key);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to write outbox event topic=" + topic, e);
        }
    }
}
