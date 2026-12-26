package com.recruitflow.candidate.portal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record CandidateProfileResponse(
    UUID id,
    String name,
    String email,
    String phone,
    String location,
    String currentRole,
    Double yearsExp,
    List<String> skills,
    String summary,
    String linkedin,
    String github,
    String resumeFileName,
    Instant resumeUploadedAt,
    String aiProvider,
    List<String> education,
    List<String> companies,
    boolean jobAlertsOptIn
) {
}
