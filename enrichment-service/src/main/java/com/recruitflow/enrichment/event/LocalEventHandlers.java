package com.recruitflow.enrichment.event;

import com.recruitflow.common.events.EnrichmentRequestedEvent;
import com.recruitflow.common.outbox.OutboxHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Local-mode subscription: outbox poller -> same handler the Kafka listener calls. */
@Configuration
public class LocalEventHandlers {

    @Bean
    OutboxHandler<EnrichmentRequestedEvent> enrichmentRequestedHandler(EnrichmentRequestedListener listener) {
        return OutboxHandler.of("enrichment-service", "enrichment.requested",
            EnrichmentRequestedEvent.class, listener::onEnrichmentRequested);
    }
}
