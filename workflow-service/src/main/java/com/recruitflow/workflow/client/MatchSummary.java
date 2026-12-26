package com.recruitflow.workflow.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record MatchSummary(UUID jobId, UUID candidateId) {
}
