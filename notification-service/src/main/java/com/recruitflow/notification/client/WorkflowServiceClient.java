package com.recruitflow.notification.client;

import java.util.List;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** A sync query - resolving the HR/ADMIN roster to notify on matching.completed. No per-job owner to narrow to (Job has no "posted by" field - same documented gap as CONVENTIONS.md's Phase 7a audit note), so every HR/ADMIN user gets the shortlist-ready email. */
@Component
public class WorkflowServiceClient {

    private final RestClient restClient;

    public WorkflowServiceClient(@Qualifier("workflowServiceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public List<HrUserSummary> listUsers() {
        List<HrUserSummary> result = restClient.get()
            .uri("/users")
            .retrieve()
            .body(new ParameterizedTypeReference<List<HrUserSummary>>() {
            });
        return result != null ? result : List.of();
    }
}
