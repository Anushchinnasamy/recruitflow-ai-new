package com.recruitflow.notification.client;

import com.recruitflow.common.exception.NotFoundException;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/** A sync query - decision.made only carries {matchId, decision} (common's DecisionMadeEvent); jobId/candidateId/score/reasoning have to be resolved here, same as Workflow Service does for the same event. */
@Component
public class MatchingServiceClient {

    private final RestClient restClient;

    public MatchingServiceClient(@Qualifier("matchingServiceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public MatchSummary getMatch(UUID matchId) {
        try {
            MatchSummary summary = restClient.get()
                .uri("/matches/{id}", matchId)
                .retrieve()
                .body(MatchSummary.class);
            if (summary == null) {
                throw new NotFoundException("Match not found: " + matchId);
            }
            return summary;
        } catch (HttpClientErrorException.NotFound e) {
            throw new NotFoundException("Match not found: " + matchId);
        }
    }
}
