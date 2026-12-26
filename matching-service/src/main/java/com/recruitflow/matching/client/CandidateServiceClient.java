package com.recruitflow.matching.client;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Only used by the one-time /backfill endpoint - a legitimate sync query per design doc
 * section 3 ("query = sync"), not part of the regular event-driven flow. The regular
 * path stays purely event-driven via the candidate.created Kafka consumer.
 */
@Component
public class CandidateServiceClient {

    private static final Logger log = LoggerFactory.getLogger(CandidateServiceClient.class);

    private final RestClient restClient;

    public CandidateServiceClient(@Qualifier("candidateServiceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public List<CandidateSummary> listAll() {
        List<CandidateSummary> result = restClient.get()
            .uri("/candidates")
            .retrieve()
            .body(new org.springframework.core.ParameterizedTypeReference<List<CandidateSummary>>() {
            });
        return result != null ? result : List.of();
    }

    /**
     * Invite a strong suggested match to apply (candidate-service enforces
     * registered/opt-in/dedupe/rate-limit/already-applied and notifies).
     * Best-effort: ranking already saved its matches, so a failure here only
     * loses the invitation, never the shortlist.
     */
    public void createInvitation(UUID jobId, UUID candidateId, String candidateEmail,
            int score, String reasoning, String jobTitle, String company) {
        try {
            Map<String, Object> result = restClient.post()
                .uri("/internal/invitations")
                .body(Map.of(
                    "jobId", jobId.toString(),
                    "candidateId", candidateId.toString(),
                    "candidateEmail", candidateEmail != null ? candidateEmail : "",
                    "score", score,
                    "reasoning", reasoning != null ? reasoning : "",
                    "jobTitle", jobTitle != null ? jobTitle : "",
                    "company", company != null ? company : ""))
                .retrieve()
                .body(new org.springframework.core.ParameterizedTypeReference<Map<String, Object>>() {
                });
            log.info("invitation for jobId={} candidateId={} score={}: {}",
                jobId, candidateId, score, result);
        } catch (Exception e) {
            log.warn("candidate-service invitation failed jobId={} candidateId={}: {}",
                jobId, candidateId, e.toString());
        }
    }
}
