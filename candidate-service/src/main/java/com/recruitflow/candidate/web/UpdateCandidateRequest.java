package com.recruitflow.candidate.web;

import java.util.Map;

public record UpdateCandidateRequest(
    String name,
    String email,
    Map<String, Object> structured
) {
}
