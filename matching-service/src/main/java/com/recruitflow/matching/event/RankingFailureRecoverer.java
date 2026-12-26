package com.recruitflow.matching.event;

import com.recruitflow.common.events.JobCreatedEvent;
import java.util.UUID;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.listener.ConsumerRecordRecoverer;
import org.springframework.stereotype.Component;

/**
 * Found live: when Matching Service starts before AI Service has finished registering
 * with Eureka, the 'aiService' circuit breaker trips on the very first embed() call, and
 * every one of the default error handler's retries fails the same way within seconds.
 * Spring Kafka's default DefaultErrorHandler still commits the offset once retries are
 * exhausted (this is a recoverable-by-default error, not a poison-pill deserialization
 * failure) - without a recoverer, that means the job.created record is just gone, with
 * only an ERROR log to show for it. The job sits in PROCESSING forever with no shortlist
 * and no way to know why.
 *
 * This only gives job.created a real recovery action (tell Job Service so the UI can
 * show something actionable). Other topics consumed here (candidate.created,
 * decision.made, enrichment.decision.made) still just get the log line below - each of
 * those failing at retry-exhaustion is a rarer, differently-shaped problem than "the
 * service I depend on hadn't finished starting yet," and inventing a recovery action
 * for them wasn't asked for.
 */
@Component
public class RankingFailureRecoverer implements ConsumerRecordRecoverer {

    private static final Logger log = LoggerFactory.getLogger(RankingFailureRecoverer.class);

    private final MatchingEventPublisher eventPublisher;

    public RankingFailureRecoverer(MatchingEventPublisher eventPublisher) {
        this.eventPublisher = eventPublisher;
    }

    @Override
    public void accept(ConsumerRecord<?, ?> record, Exception exception) {
        log.error("giving up on {}-{}@{} (key={}) after retries exhausted: {}",
            record.topic(), record.partition(), record.offset(), record.key(), exception.getMessage());

        if ("job.created".equals(record.topic()) && record.value() instanceof JobCreatedEvent event) {
            eventPublisher.publishRankingFailed(UUID.fromString(event.jobId()), summarize(exception));
        }
    }

    private String summarize(Exception exception) {
        Throwable cause = exception;
        while (cause.getCause() != null && cause.getCause() != cause) {
            cause = cause.getCause();
        }
        String message = cause.getMessage();
        return message != null ? message : cause.getClass().getSimpleName();
    }
}
