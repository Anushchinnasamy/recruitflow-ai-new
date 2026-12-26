package com.recruitflow.notification.event;

import com.recruitflow.common.events.MatchingCompletedEvent;
import com.recruitflow.notification.NotificationOrchestrator;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class MatchingCompletedListener {

    private static final Logger log = LoggerFactory.getLogger(MatchingCompletedListener.class);

    private final NotificationOrchestrator orchestrator;

    public MatchingCompletedListener(NotificationOrchestrator orchestrator) {
        this.orchestrator = orchestrator;
    }

    @KafkaListener(topics = "matching.completed", groupId = "notification-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onMatchingCompleted(MatchingCompletedEvent event) {
        log.info("received matching.completed jobId={}", event.jobId());
        orchestrator.onMatchingCompleted(UUID.fromString(event.jobId()));
    }
}
