package com.recruitflow.matching.ranking;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * The timeout half of Phase 6's re-trigger design: if candidate.created arrivals never
 * push an awaiting job over its threshold, this eventually forces a decision instead of
 * leaving it parked forever. Forward recovery (design doc section 4's saga compensation
 * rule), not rollback - the job still gets ranked, just with fewer candidates than
 * originally wanted.
 */
@Component
public class EnrichmentTimeoutChecker {

    private static final Logger log = LoggerFactory.getLogger(EnrichmentTimeoutChecker.class);

    private final AwaitingEnrichmentRepository awaitingRepository;
    private final RankingService rankingService;
    private final Duration timeout;

    public EnrichmentTimeoutChecker(
        AwaitingEnrichmentRepository awaitingRepository,
        RankingService rankingService,
        @Value("${matching.enrichment.timeout-minutes}") long timeoutMinutes) {
        this.awaitingRepository = awaitingRepository;
        this.rankingService = rankingService;
        this.timeout = Duration.ofMinutes(timeoutMinutes);
    }

    @Scheduled(fixedDelayString = "${matching.enrichment.timeout-check-interval-ms}")
    public void checkTimeouts() {
        Instant cutoff = Instant.now().minus(timeout);
        List<AwaitingEnrichment> expired = awaitingRepository.findByRequestedAtBeforeAndBlockingTrue(cutoff);
        for (AwaitingEnrichment awaiting : expired) {
            rankingService.resumeWithAvailable(awaiting);
        }
    }
}
