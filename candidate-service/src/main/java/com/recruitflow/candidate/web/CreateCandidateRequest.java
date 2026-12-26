package com.recruitflow.candidate.web;

import com.recruitflow.candidate.CandidateSource;
import java.util.Map;

public record CreateCandidateRequest(
    String name,
    String email,
    CandidateSource source,
    String externalRef,
    Map<String, Object> structured
) {
}
