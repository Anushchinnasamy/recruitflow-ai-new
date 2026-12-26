package com.recruitflow.workflow.client;

import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Best-effort mirror of a match-level request-info into the portal
 * application's message thread (candidate-service owns applications/messages).
 * 204 from candidate-service = sourced candidate, no portal application, no
 * thread - expected, not an error. Failures are logged, never fail the
 * decision (it is already recorded and decision.made already notified).
 */
@Component
public class CandidateServiceClient {

    private static final Logger log = LoggerFactory.getLogger(CandidateServiceClient.class);

    private final RestClient restClient;

    public CandidateServiceClient(@Qualifier("candidateServiceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public void requestInfoMessage(UUID jobId, UUID candidateId, String body, String senderEmail) {
        try {
            restClient.post().uri("/applications/internal/request-info")
                .body(Map.of(
                    "jobId", jobId.toString(),
                    "candidateId", candidateId.toString(),
                    "body", body != null ? body : "",
                    "senderEmail", senderEmail != null ? senderEmail : ""))
                .retrieve().toBodilessEntity();
        } catch (Exception e) {
            log.warn("candidate-service request-info message mirror failed jobId={} candidateId={}: {}",
                jobId, candidateId, e.toString());
        }
    }
}
