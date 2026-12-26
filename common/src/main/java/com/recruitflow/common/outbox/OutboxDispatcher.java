package com.recruitflow.common.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;

/** Runs one claimed delivery on the shared async executor (in-process @Async). */
public class OutboxDispatcher {

    private static final Logger log = LoggerFactory.getLogger(OutboxDispatcher.class);

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public OutboxDispatcher(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    @Async("recruitflowTaskExecutor")
    public void dispatch(OutboxHandler<?> handler, UUID outboxId, String payloadJson) {
        try {
            Object event = objectMapper.readValue(payloadJson, handler.eventType());
            handler.dispatch(event);
            jdbc.update("""
                UPDATE event_delivery SET status='DELIVERED', updated_at=now(), last_error=NULL
                WHERE outbox_id=? AND consumer=?""", outboxId, handler.consumer());
            log.info("outbox delivered topic={} consumer={} id={}", handler.topic(), handler.consumer(), outboxId);
        } catch (Exception e) {
            log.warn("outbox delivery failed topic={} consumer={} id={}: {}",
                handler.topic(), handler.consumer(), outboxId, e.toString());
            jdbc.update("""
                UPDATE event_delivery SET status='FAILED', updated_at=now(), last_error=?
                WHERE outbox_id=? AND consumer=?""",
                String.valueOf(e).substring(0, Math.min(500, String.valueOf(e).length())),
                outboxId, handler.consumer());
        }
    }
}
