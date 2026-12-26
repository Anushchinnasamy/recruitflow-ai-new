package com.recruitflow.notification.event;

import com.recruitflow.common.events.DecisionMadeEvent;
import com.recruitflow.notification.NotificationOrchestrator;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class DecisionMadeListener {

    private static final Logger log = LoggerFactory.getLogger(DecisionMadeListener.class);

    private final NotificationOrchestrator orchestrator;

    public DecisionMadeListener(NotificationOrchestrator orchestrator) {
        this.orchestrator = orchestrator;
    }

    @KafkaListener(topics = "decision.made", groupId = "notification-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onDecisionMade(DecisionMadeEvent event) {
        log.info("received decision.made matchId={} decision={}", event.matchId(), event.decision());
        orchestrator.onDecisionMade(UUID.fromString(event.matchId()), event.decision(), event.hrNotes());
    }
}
