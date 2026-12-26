package com.recruitflow.common.outbox;

import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Polls the shared local outbox for this service's subscriptions and claims each
 * event per consumer (event_delivery row), giving at-least-once delivery with
 * bounded retries - the local stand-in for Kafka consumer groups. Handlers are
 * idempotent by design (upserts / unique constraints), same as the Kafka path.
 */
public class OutboxPoller {

    private static final Logger log = LoggerFactory.getLogger(OutboxPoller.class);
    private static final int MAX_ATTEMPTS = 5;
    private static final int BATCH = 50;

    private final JdbcTemplate jdbc;
    private final OutboxDispatcher dispatcher;
    private final List<OutboxHandler<?>> handlers;

    public OutboxPoller(JdbcTemplate jdbc, OutboxDispatcher dispatcher, List<OutboxHandler<?>> handlers) {
        this.jdbc = jdbc;
        this.dispatcher = dispatcher;
        this.handlers = handlers;
        OutboxEventPublisher.ensureTables(jdbc);
        log.info("local outbox poller active subscriptions={} (no Kafka broker in local mode)",
            handlers.stream().map(h -> h.consumer() + ":" + h.topic()).toList());
    }

    @Scheduled(fixedDelayString = "${recruitflow.events.poll-delay-ms:1000}",
               initialDelayString = "${recruitflow.events.poll-initial-delay-ms:3000}")
    public void poll() {
        for (OutboxHandler<?> handler : handlers) {
            try {
                pollHandler(handler);
            } catch (Exception e) {
                log.warn("outbox poll failed consumer={} topic={}: {}", handler.consumer(), handler.topic(), e.toString());
            }
        }
    }

    private void pollHandler(OutboxHandler<?> handler) {
        List<Object[]> rows = jdbc.query("""
            SELECT o.id, o.payload::text FROM event_outbox o
            LEFT JOIN event_delivery d ON d.outbox_id = o.id AND d.consumer = ?
            WHERE o.topic = ?
              AND (d.outbox_id IS NULL
                   OR (d.status = 'FAILED' AND d.attempts < ? AND d.updated_at < now() - interval '10 seconds'))
            ORDER BY o.created_at
            LIMIT ?""",
            (rs, n) -> new Object[]{rs.getObject(1, UUID.class), rs.getString(2)},
            handler.consumer(), handler.topic(), MAX_ATTEMPTS, BATCH);

        for (Object[] row : rows) {
            UUID id = (UUID) row[0];
            int claimed = jdbc.update("""
                INSERT INTO event_delivery (outbox_id, consumer, status, attempts, updated_at)
                VALUES (?, ?, 'PROCESSING', 1, now())
                ON CONFLICT (outbox_id, consumer) DO UPDATE
                  SET status='PROCESSING', attempts=event_delivery.attempts+1, updated_at=now()
                  WHERE event_delivery.status='FAILED'""", id, handler.consumer());
            if (claimed > 0) {
                dispatcher.dispatch(handler, id, (String) row[1]);
            }
        }
    }
}
