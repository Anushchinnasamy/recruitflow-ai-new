package com.recruitflow.job.event;

import com.recruitflow.common.events.MatchingCompletedEvent;
import com.recruitflow.job.Job;
import com.recruitflow.job.JobRepository;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Job status is owned exclusively by Job Service's own DB (database-per-service), so
 * Matching Service - which does the actual ranking - can't set it directly. Instead
 * Matching publishes matching.completed and Job Service reacts to its own event,
 * exactly the choreography pattern from design doc section 4: no central coordinator
 * telling Job Service "go update your status now."
 */
@Component
public class MatchingCompletedListener {

    private static final Logger log = LoggerFactory.getLogger(MatchingCompletedListener.class);

    private final JobRepository repository;

    public MatchingCompletedListener(JobRepository repository) {
        this.repository = repository;
    }

    @KafkaListener(topics = "matching.completed", groupId = "job-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    @Transactional
    public void onMatchingCompleted(MatchingCompletedEvent event) {
        UUID jobId = UUID.fromString(event.jobId());
        repository.findById(jobId).ifPresentOrElse(
            job -> {
                job.markReady();
                log.info("job marked READY id={}", jobId);
            },
            () -> log.warn("matching.completed for unknown jobId={}", jobId)
        );
    }
}
