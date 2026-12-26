package com.recruitflow.notification.event;

import com.recruitflow.common.events.EnrichmentApprovalRequestedEvent;
import com.recruitflow.notification.NotificationOrchestrator;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class EnrichmentApprovalRequestedListener {

    private static final Logger log = LoggerFactory.getLogger(EnrichmentApprovalRequestedListener.class);

    private final NotificationOrchestrator orchestrator;

    public EnrichmentApprovalRequestedListener(NotificationOrchestrator orchestrator) {
        this.orchestrator = orchestrator;
    }

    @KafkaListener(topics = "enrichment.approval.requested", groupId = "notification-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onEnrichmentApprovalRequested(EnrichmentApprovalRequestedEvent event) {
        log.info("received enrichment.approval.requested jobId={} skills={} deficit={}",
            event.jobId(), event.skills(), event.deficit());
        orchestrator.onEnrichmentApprovalRequested(UUID.fromString(event.jobId()), event.skills(), event.deficit());
    }
}
