package com.recruitflow.candidate.invitation;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * "You're a strong match - please apply" invitation, created when ranking
 * scores a registered candidate >= 70 for a job they have not applied to.
 * One row per (job, candidate) ever: re-ranking never re-invites (dedupe is
 * the unique constraint plus the service check). Expires 14 days after
 * creation; expiry is applied lazily on read (no scheduler needed).
 */
@Entity
@Table(name = "job_invitations",
    uniqueConstraints = @UniqueConstraint(columnNames = {"job_id", "candidate_id"}))
public class JobInvitation {

    public static final int EXPIRY_DAYS = 14;

    @Id
    private UUID id;

    @Column(name = "job_id", nullable = false)
    private UUID jobId;

    @Column(name = "candidate_id", nullable = false)
    private UUID candidateId;

    @Column(name = "candidate_email", nullable = false)
    private String candidateEmail;

    @Column(name = "job_title")
    private String jobTitle;

    private String company;

    @Column(nullable = false)
    private int score;

    @Column(columnDefinition = "text")
    private String reasoning;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private InvitationStatus status;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "viewed_at")
    private Instant viewedAt;

    /** When the candidate applied or declined. */
    @Column(name = "responded_at")
    private Instant respondedAt;

    protected JobInvitation() {
        // JPA
    }

    public JobInvitation(UUID jobId, UUID candidateId, String candidateEmail,
            String jobTitle, String company, int score, String reasoning) {
        this.id = UUID.randomUUID();
        this.jobId = jobId;
        this.candidateId = candidateId;
        this.candidateEmail = candidateEmail;
        this.jobTitle = jobTitle;
        this.company = company;
        this.score = score;
        this.reasoning = reasoning;
        this.status = InvitationStatus.INVITED;
        this.createdAt = Instant.now();
        this.expiresAt = this.createdAt.plus(EXPIRY_DAYS, ChronoUnit.DAYS);
    }

    /** Lazily expire an unanswered invitation past its deadline. Returns true if changed. */
    public boolean refreshExpiry(Instant now) {
        if ((status == InvitationStatus.INVITED || status == InvitationStatus.VIEWED)
                && expiresAt != null && now.isAfter(expiresAt)) {
            status = InvitationStatus.EXPIRED;
            return true;
        }
        return false;
    }

    public void markViewed() {
        if (status == InvitationStatus.INVITED) {
            status = InvitationStatus.VIEWED;
            viewedAt = Instant.now();
        }
    }

    public void markDeclined() {
        status = InvitationStatus.DECLINED;
        respondedAt = Instant.now();
    }

    public void markApplied() {
        status = InvitationStatus.APPLIED;
        respondedAt = Instant.now();
        if (viewedAt == null) {
            viewedAt = respondedAt;
        }
    }

    public UUID getId() { return id; }
    public UUID getJobId() { return jobId; }
    public UUID getCandidateId() { return candidateId; }
    public String getCandidateEmail() { return candidateEmail; }
    public String getJobTitle() { return jobTitle; }
    public String getCompany() { return company; }
    public int getScore() { return score; }
    public String getReasoning() { return reasoning; }
    public InvitationStatus getStatus() { return status; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getViewedAt() { return viewedAt; }
    public Instant getRespondedAt() { return respondedAt; }
}
