package com.recruitflow.workflow.event;

import com.recruitflow.common.events.EnrichmentApprovalRequestedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Same role as MatchingCompletedListener: Workflow Service doesn't persist anything
 * from this event itself (EnrichmentApproval is only written once HR/admin actually
 * decides, via EnrichmentApprovalController) - Notification Service is what turns this
 * into a real "go decide" alert. This is just the log-visible signal that a job is now
 * sitting in this state.
 */
@Component
public class EnrichmentApprovalRequestedListener {

    private static final Logger log = LoggerFactory.getLogger(EnrichmentApprovalRequestedListener.class);

    @KafkaListener(topics = "enrichment.approval.requested", groupId = "workflow-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onEnrichmentApprovalRequested(EnrichmentApprovalRequestedEvent event) {
        log.info("external sourcing approval needed: jobId={} skills={} deficit={}",
            event.jobId(), event.skills(), event.deficit());
    }
}
