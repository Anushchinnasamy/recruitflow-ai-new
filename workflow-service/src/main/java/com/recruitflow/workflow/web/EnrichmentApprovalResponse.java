package com.recruitflow.workflow.web;

import com.recruitflow.common.events.EnrichmentDecision;
import com.recruitflow.workflow.EnrichmentApproval;
import java.time.Instant;
import java.util.UUID;

public record EnrichmentApprovalResponse(UUID id, UUID jobId, EnrichmentDecision decision, String actor, Instant createdAt) {

    public static EnrichmentApprovalResponse from(EnrichmentApproval a) {
        return new EnrichmentApprovalResponse(a.getId(), a.getJobId(), a.getDecision(), a.getActor(), a.getCreatedAt());
    }
}
