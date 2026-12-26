package com.recruitflow.job.event;

import com.recruitflow.common.events.RankingFailedEvent;
import com.recruitflow.job.JobRepository;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Same choreography as MatchingCompletedListener: Job Service owns job status, so it
 * reacts to Matching Service's own event rather than being told directly. See
 * RankingFailureRecoverer (matching-service) for what publishes this.
 */
@Component
public class RankingFailedListener {

    private static final Logger log = LoggerFactory.getLogger(RankingFailedListener.class);

    private final JobRepository repository;

    public RankingFailedListener(JobRepository repository) {
        this.repository = repository;
    }

    @KafkaListener(topics = "ranking.failed", groupId = "job-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    @Transactional
    public void onRankingFailed(RankingFailedEvent event) {
        UUID jobId = UUID.fromString(event.jobId());
        repository.findById(jobId).ifPresentOrElse(
            job -> {
                job.markFailed(event.reason());
                log.warn("job marked FAILED id={} reason={}", jobId, event.reason());
            },
            () -> log.warn("ranking.failed for unknown jobId={}", jobId)
        );
    }
}
