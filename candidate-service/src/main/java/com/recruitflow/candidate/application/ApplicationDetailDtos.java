package com.recruitflow.candidate.application;

import com.recruitflow.candidate.application.ApplicationDtos.ApplicationResponse;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/** HR application-detail payload: application + extracted profile + resume + match. */
public final class ApplicationDetailDtos {

    private ApplicationDetailDtos() {
    }

    /** Profile fields extracted from the resume / candidate profile (structured jsonb). */
    public record ExtractedProfile(
        String name,
        String email,
        String phone,
        String location,
        String currentRole,
        Double yearsExp,
        String seniority,
        String summary,
        String linkedin,
        String github,
        List<String> skills,
        List<String> education,
        List<String> companies,
        /** Raw structured profile minus resume_text (served separately below). */
        Map<String, Object> structured
    ) {
    }

    /**
     * Resume text + file metadata. Only the file name/upload time are stored
     * (the original bytes are not persisted), so fileSizeBytes is always null
     * and contentType is inferred from the file-name extension.
     */
    public record ResumeDetail(
        boolean hasResume,
        String fileName,
        Instant uploadedAt,
        String contentType,
        Long fileSizeBytes,
        String aiProvider,
        String text
    ) {
    }

    /** AI match assessment captured at apply time; null fields if never scored. */
    public record MatchDetail(
        Integer score,
        String reasoning,
        List<String> concerns,
        String aiProvider
    ) {
    }

    public record ApplicationDetailResponse(
        ApplicationResponse application,
        ExtractedProfile candidate,
        List<String> skills,
        ResumeDetail resume,
        String resumeText,
        MatchDetail match,
        Instant viewedAt,
        String viewedByEmail,
        long unreadMessageCount
    ) {
    }
}
