package com.recruitflow.job.event;

import com.recruitflow.common.events.MatchingCompletedEvent;
import com.recruitflow.common.events.RankingFailedEvent;
import com.recruitflow.common.outbox.OutboxHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Local-mode subscriptions: outbox poller -> same handlers the Kafka listeners call. */
@Configuration
public class LocalEventHandlers {

    @Bean
    OutboxHandler<MatchingCompletedEvent> matchingCompletedHandler(MatchingCompletedListener listener) {
        return OutboxHandler.of("job-service", "matching.completed",
            MatchingCompletedEvent.class, listener::onMatchingCompleted);
    }

    @Bean
    OutboxHandler<RankingFailedEvent> rankingFailedHandler(RankingFailedListener listener) {
        return OutboxHandler.of("job-service", "ranking.failed",
            RankingFailedEvent.class, listener::onRankingFailed);
    }
}
