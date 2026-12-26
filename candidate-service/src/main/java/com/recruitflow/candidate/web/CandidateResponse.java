package com.recruitflow.candidate.web;

import com.recruitflow.candidate.Candidate;
import com.recruitflow.candidate.CandidateSource;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record CandidateResponse(
    UUID id,
    String name,
    String email,
    CandidateSource source,
    String externalRef,
    Map<String, Object> structured,
    Instant createdAt,
    Instant updatedAt
) {

    public static CandidateResponse from(Candidate candidate) {
        return new CandidateResponse(
            candidate.getId(),
            candidate.getName(),
            candidate.getEmail(),
            candidate.getSource(),
            candidate.getExternalRef(),
            candidate.getStructured(),
            candidate.getCreatedAt(),
            candidate.getUpdatedAt()
        );
    }
}
