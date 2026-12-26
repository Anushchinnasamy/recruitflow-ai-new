package com.recruitflow.matching.event;

import com.recruitflow.common.events.DecisionMadeEvent;
import com.recruitflow.matching.ranking.RankingService;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** Phase 7's optional feedback loop - see RankingService.recordDecisionAndMaybeRescore(). */
@Component
public class DecisionMadeListener {

    private static final Logger log = LoggerFactory.getLogger(DecisionMadeListener.class);

    private final RankingService rankingService;

    public DecisionMadeListener(RankingService rankingService) {
        this.rankingService = rankingService;
    }

    @KafkaListener(topics = "decision.made", groupId = "matching-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onDecisionMade(DecisionMadeEvent event) {
        log.info("received decision.made matchId={} decision={}", event.matchId(), event.decision());
        rankingService.recordDecisionAndMaybeRescore(UUID.fromString(event.matchId()), event.decision());
    }
}
