package com.recruitflow.candidate.event;

import com.recruitflow.common.events.CandidateDiscoveredEvent;
import com.recruitflow.common.outbox.OutboxHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Local-mode subscriptions: outbox poller -> same handler the Kafka listener calls. */
@Configuration
public class LocalEventHandlers {

    @Bean
    OutboxHandler<CandidateDiscoveredEvent> candidateDiscoveredHandler(CandidateDiscoveredListener listener) {
        return OutboxHandler.of("candidate-service", "candidate.discovered",
            CandidateDiscoveredEvent.class, listener::onCandidateDiscovered);
    }
}
