package com.recruitflow.candidate.application;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ApplicationDtos {

    private ApplicationDtos() {
    }

    /** noticePeriod/currentCtc/expectedCtc accept numbers or strings from the form. */
    public record CreateApplicationRequest(
        UUID jobId,
        String coverLetter,
        String phone,
        JsonNode noticePeriod,
        JsonNode currentCtc,
        JsonNode expectedCtc
    ) {
    }

    public record UpdateStatusRequest(String status, String note) {
    }

    /** eventType: STATUS, VIEWED (first HR open) or INFO_REQUESTED. */
    public record TimelineEntry(ApplicationStatus status, String eventType, String note, Instant createdAt) {
        public static TimelineEntry from(ApplicationTimeline entry) {
            return new TimelineEntry(entry.getStatus(),
                entry.getEventType() != null ? entry.getEventType() : "STATUS",
                entry.getNote(), entry.getCreatedAt());
        }
    }

    public record ApplicationResponse(
        UUID id,
        UUID jobId,
        String jobTitle,
        UUID candidateId,
        String candidateName,
        String candidateEmail,
        ApplicationStatus status,
        Integer matchScore,
        String reasoning,
        List<String> concerns,
        String aiProvider,
        String coverLetter,
        String phone,
        String noticePeriod,
        String currentCtc,
        String expectedCtc,
        String resumeFileName,
        /** First HR open; null until HR views the application. */
        Instant viewedAt,
        /** Unread thread messages for the viewer (candidate: from HR; HR: from candidate). */
        long unreadMessageCount,
        Instant appliedAt,
        Instant updatedAt,
        List<TimelineEntry> timeline
    ) {
        public static ApplicationResponse from(JobApplication app, List<ApplicationTimeline> timeline) {
            return from(app, timeline, 0);
        }

        public static ApplicationResponse from(JobApplication app, List<ApplicationTimeline> timeline,
                long unreadMessageCount) {
            return new ApplicationResponse(
                app.getId(), app.getJobId(), app.getJobTitle(), app.getCandidateId(),
                app.getCandidateName(), app.getCandidateEmail(), app.getStatus(),
                app.getMatchScore(), app.getReasoning(),
                app.getConcerns() != null ? app.getConcerns() : List.of(),
                app.getAiProvider(), app.getCoverLetter(), app.getPhone(),
                app.getNoticePeriod(), app.getCurrentCtc(), app.getExpectedCtc(),
                app.getResumeFileName(), app.getViewedAt(), unreadMessageCount,
                app.getAppliedAt(), app.getUpdatedAt(),
                timeline.stream().map(TimelineEntry::from).toList());
        }
    }
}
