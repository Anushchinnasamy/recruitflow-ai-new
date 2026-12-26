package com.recruitflow.matching.event;

import com.recruitflow.common.events.CandidateCreatedEvent;
import com.recruitflow.common.events.CandidateUpdatedEvent;
import com.recruitflow.common.events.DecisionMadeEvent;
import com.recruitflow.common.events.EnrichmentDecisionMadeEvent;
import com.recruitflow.common.events.JobCreatedEvent;
import com.recruitflow.common.outbox.OutboxHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Local-mode subscriptions: outbox poller -> same handlers the Kafka listeners call. */
@Configuration
public class LocalEventHandlers {

    @Bean
    OutboxHandler<JobCreatedEvent> jobCreatedHandler(JobCreatedListener listener) {
        return OutboxHandler.of("matching-service", "job.created", JobCreatedEvent.class, listener::onJobCreated);
    }

    @Bean
    OutboxHandler<CandidateCreatedEvent> candidateCreatedHandler(CandidateCreatedListener listener) {
        return OutboxHandler.of("matching-service", "candidate.created",
            CandidateCreatedEvent.class, listener::onCandidateCreated);
    }

    @Bean
    OutboxHandler<CandidateUpdatedEvent> candidateUpdatedHandler(CandidateCreatedListener listener) {
        return OutboxHandler.of("matching-service", "candidate.updated",
            CandidateUpdatedEvent.class, listener::onCandidateUpdated);
    }

    @Bean
    OutboxHandler<DecisionMadeEvent> decisionMadeHandler(DecisionMadeListener listener) {
        return OutboxHandler.of("matching-service", "decision.made", DecisionMadeEvent.class, listener::onDecisionMade);
    }

    @Bean
    OutboxHandler<EnrichmentDecisionMadeEvent> enrichmentDecisionHandler(EnrichmentDecisionListener listener) {
        return OutboxHandler.of("matching-service", "enrichment.decision.made",
            EnrichmentDecisionMadeEvent.class, listener::onEnrichmentDecisionMade);
    }
}
