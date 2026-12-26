package com.recruitflow.workflow.client;

import com.recruitflow.common.exception.NotFoundException;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/**
 * A sync query (design doc section 3's rule) - Workflow Service needs to know which
 * job/candidate a matchId actually belongs to before it can record a decision or file
 * it under the right job's audit trail. Read-only, one call per decision - not part of
 * any hot event-driven path.
 */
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
