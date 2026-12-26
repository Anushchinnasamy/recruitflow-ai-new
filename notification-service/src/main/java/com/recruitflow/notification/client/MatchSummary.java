package com.recruitflow.notification.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.UUID;

/** Narrow view of Matching Service's MatchResponse - just what a decision email needs. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record MatchSummary(UUID id, UUID jobId, UUID candidateId, int score, String reasoning, String exceptionReason) {
}
