package com.recruitflow.candidate.invitation;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class InvitationDtos {

    private InvitationDtos() {
    }

    /** Internal create call from matching-service after ranking (score >= 70). */
    public record CreateInvitationRequest(
        UUID jobId,
        UUID candidateId,
        String candidateEmail,
        Integer score,
        String reasoning,
        String jobTitle,
        String company
    ) {
    }

    public record InvitationResponse(
        UUID id,
        UUID jobId,
        String jobTitle,
        String company,
        UUID candidateId,
        String candidateEmail,
        int score,
        String reasoning,
        InvitationStatus status,
        Instant expiresAt,
        Instant createdAt,
        Instant viewedAt,
        Instant respondedAt
    ) {
        public static InvitationResponse from(JobInvitation invitation) {
            return new InvitationResponse(
                invitation.getId(), invitation.getJobId(), invitation.getJobTitle(),
                invitation.getCompany(), invitation.getCandidateId(),
                invitation.getCandidateEmail(), invitation.getScore(),
                invitation.getReasoning(), invitation.getStatus(),
                invitation.getExpiresAt(), invitation.getCreatedAt(),
                invitation.getViewedAt(), invitation.getRespondedAt());
        }
    }

    /**
     * Internal create outcome. created=false with a machine-readable reason
     * (DUPLICATE, ALREADY_APPLIED, NOT_REGISTERED, OPTED_OUT, RATE_LIMITED,
     * LOW_SCORE, CANDIDATE_NOT_FOUND) is a normal skip, not an error.
     */
    public record CreateInvitationResult(
        boolean created,
        String reason,
        InvitationResponse invitation
    ) {
    }

    /** HR conversion stats for one job's invitations. Rates are 0..1 fractions of total. */
    public record InvitationStats(
        UUID jobId,
        long total,
        long invited,
        long viewed,
        long applied,
        long declined,
        long expired,
        double viewRate,
        double conversionRate
    ) {
    }

    public record HrJobInvitationsResponse(
        UUID jobId,
        List<InvitationResponse> invitations,
        InvitationStats stats
    ) {
    }
}
