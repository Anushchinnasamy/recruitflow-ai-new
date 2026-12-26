package com.recruitflow.matching.event;

import com.recruitflow.common.events.EnrichmentDecisionMadeEvent;
import com.recruitflow.matching.ranking.RankingService;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** The approval gate's other half - see RankingService.handleEnrichmentDecision(). */
@Component
public class EnrichmentDecisionListener {

    private static final Logger log = LoggerFactory.getLogger(EnrichmentDecisionListener.class);

    private final RankingService rankingService;

    public EnrichmentDecisionListener(RankingService rankingService) {
        this.rankingService = rankingService;
    }

    @KafkaListener(topics = "enrichment.decision.made", groupId = "matching-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onEnrichmentDecisionMade(EnrichmentDecisionMadeEvent event) {
        log.info("received enrichment.decision.made jobId={} decision={} actor={}",
            event.jobId(), event.decision(), event.actor());
        rankingService.handleEnrichmentDecision(UUID.fromString(event.jobId()), event.decision());
    }
}
