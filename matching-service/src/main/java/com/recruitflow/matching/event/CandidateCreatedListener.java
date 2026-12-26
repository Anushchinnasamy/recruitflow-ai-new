package com.recruitflow.matching.event;

import com.recruitflow.common.events.CandidateCreatedEvent;
import com.recruitflow.common.events.CandidateUpdatedEvent;
import com.recruitflow.matching.MatchingService;
import com.recruitflow.matching.ranking.RankingService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * This is the cross-service event flow the design doc calls "the AI clicks moment":
 * Candidate Service persists and publishes, this consumes independently, with no
 * coordinator involved (choreography, not orchestration). The gap between a candidate
 * being created and becoming searchable here is the eventual-consistency window - real,
 * observable, and fine for this domain (design doc section 5).
 *
 * Phase 6: every new candidate is also a chance to unblock a job stuck waiting on
 * enrichment - see RankingService.tryResumeAwaitingJobs().
 */
@Component
public class CandidateCreatedListener {

    private static final Logger log = LoggerFactory.getLogger(CandidateCreatedListener.class);

    private final MatchingService matchingService;
    private final RankingService rankingService;

    public CandidateCreatedListener(MatchingService matchingService, RankingService rankingService) {
        this.matchingService = matchingService;
        this.rankingService = rankingService;
    }

    @KafkaListener(topics = "candidate.created", groupId = "matching-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onCandidateCreated(CandidateCreatedEvent event) {
        log.info("received candidate.created candidateId={} correlationId={}",
            event.candidateId(), event.correlationId());
        matchingService.embedAndStore(java.util.UUID.fromString(event.candidateId()), event.profile());
        rankingService.tryResumeAwaitingJobs();
    }

    /** candidate.updated: re-embed the refreshed profile (idempotent upsert). */
    @org.springframework.kafka.annotation.KafkaListener(topics = "candidate.updated", groupId = "matching-service",
        autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onCandidateUpdated(CandidateUpdatedEvent event) {
        log.info("received candidate.updated candidateId={} correlationId={}",
            event.candidateId(), event.correlationId());
        matchingService.embedAndStore(java.util.UUID.fromString(event.candidateId()), event.profile());
        rankingService.tryResumeAwaitingJobs();
    }
}
