package com.recruitflow.matching.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.Map;
import java.util.UUID;

/** Narrow view of Candidate Service's CandidateResponse - tolerant of extra fields. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record CandidateSummary(UUID id, String name, String email, String source,
                               Map<String, Object> structured) {
}
