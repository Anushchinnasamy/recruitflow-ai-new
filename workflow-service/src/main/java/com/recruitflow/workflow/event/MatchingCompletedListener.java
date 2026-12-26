package com.recruitflow.workflow.event;

import com.recruitflow.common.events.MatchingCompletedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * "Shortlist ready for review" (design doc Phase 7). Workflow Service doesn't persist
 * anything from this event itself - GET /jobs/{id}/matches (Matching Service) is the
 * actual source of what's reviewable; this is the signal that HR now has something to
 * look at. Notification Service (Phase 8) is the one that turns this into a real
 * "hey, go review this" alert.
 */
@Component
public class MatchingCompletedListener {

    private static final Logger log = LoggerFactory.getLogger(MatchingCompletedListener.class);

    @KafkaListener(topics = "matching.completed", groupId = "workflow-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onMatchingCompleted(MatchingCompletedEvent event) {
        log.info("shortlist ready for review: jobId={}", event.jobId());
    }
}
