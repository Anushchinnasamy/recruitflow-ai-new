package com.recruitflow.notification.client;

import com.recruitflow.common.exception.NotFoundException;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/** A sync query - resolving the candidate's name/email/source before deciding real vs. simulated and rendering a template. */
@Component
public class CandidateServiceClient {

    private final RestClient restClient;

    public CandidateServiceClient(@Qualifier("candidateServiceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public CandidateSummary getCandidate(UUID candidateId) {
        try {
            CandidateSummary summary = restClient.get()
                .uri("/candidates/{id}", candidateId)
                .retrieve()
                .body(CandidateSummary.class);
            if (summary == null) {
                throw new NotFoundException("Candidate not found: " + candidateId);
            }
            return summary;
        } catch (HttpClientErrorException.NotFound e) {
            throw new NotFoundException("Candidate not found: " + candidateId);
        }
    }
}
