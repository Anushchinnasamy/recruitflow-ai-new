package com.recruitflow.matching.event;

import com.recruitflow.common.events.JobCreatedEvent;
import com.recruitflow.matching.ranking.RankingService;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class JobCreatedListener {

    private static final Logger log = LoggerFactory.getLogger(JobCreatedListener.class);

    private final RankingService rankingService;

    public JobCreatedListener(RankingService rankingService) {
        this.rankingService = rankingService;
    }

    @KafkaListener(topics = "job.created", groupId = "matching-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onJobCreated(JobCreatedEvent event) {
        log.info("received job.created jobId={} threshold={} correlationId={}",
            event.jobId(), event.candidateThreshold(), event.correlationId());
        rankingService.rankJob(UUID.fromString(event.jobId()), event.structuredJD(), event.candidateThreshold());
    }
}
