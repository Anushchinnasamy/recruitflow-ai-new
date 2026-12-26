package com.recruitflow.notification.event;

import com.recruitflow.common.events.DecisionMadeEvent;
import com.recruitflow.common.events.EnrichmentApprovalRequestedEvent;
import com.recruitflow.common.events.MatchingCompletedEvent;
import com.recruitflow.common.outbox.OutboxHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Local-mode subscriptions: outbox poller -> same handlers the Kafka listeners call. */
@Configuration
public class LocalEventHandlers {

    @Bean
    OutboxHandler<MatchingCompletedEvent> matchingCompletedHandler(MatchingCompletedListener listener) {
        return OutboxHandler.of("notification-service", "matching.completed",
            MatchingCompletedEvent.class, listener::onMatchingCompleted);
    }

    @Bean
    OutboxHandler<DecisionMadeEvent> decisionMadeHandler(DecisionMadeListener listener) {
        return OutboxHandler.of("notification-service", "decision.made",
            DecisionMadeEvent.class, listener::onDecisionMade);
    }

    @Bean
    OutboxHandler<EnrichmentApprovalRequestedEvent> enrichmentApprovalHandler(
            EnrichmentApprovalRequestedListener listener) {
        return OutboxHandler.of("notification-service", "enrichment.approval.requested",
            EnrichmentApprovalRequestedEvent.class, listener::onEnrichmentApprovalRequested);
    }
}
