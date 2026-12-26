package com.recruitflow.enrichment.event;

import com.recruitflow.common.events.EnrichmentRequestedEvent;
import com.recruitflow.enrichment.EnrichmentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class EnrichmentRequestedListener {

    private static final Logger log = LoggerFactory.getLogger(EnrichmentRequestedListener.class);

    private final EnrichmentService enrichmentService;

    public EnrichmentRequestedListener(EnrichmentService enrichmentService) {
        this.enrichmentService = enrichmentService;
    }

    @KafkaListener(topics = "enrichment.requested", groupId = "enrichment-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onEnrichmentRequested(EnrichmentRequestedEvent event) {
        log.info("received enrichment.requested jobId={} skills={} deficit={}",
            event.jobId(), event.skills(), event.deficit());
        enrichmentService.enrich(event.jobId(), event.skills(), event.deficit());
    }
}
