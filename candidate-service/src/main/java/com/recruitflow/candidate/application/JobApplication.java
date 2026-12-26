package com.recruitflow.candidate.application;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A careers-portal application. One per (candidate email, job) - duplicates are 409. */
@Entity
@Table(name = "candidate_applications",
    uniqueConstraints = @UniqueConstraint(columnNames = {"candidate_email", "job_id"}))
public class JobApplication {

    @Id
    private UUID id;

    @Column(name = "job_id", nullable = false)
    private UUID jobId;

    @Column(name = "job_title")
    private String jobTitle;

    @Column(name = "candidate_id", nullable = false)
    private UUID candidateId;

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "candidate_name")
    private String candidateName;

    @Column(name = "candidate_email", nullable = false)
    private String candidateEmail;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ApplicationStatus status;

    @Column(name = "match_score")
    private Integer matchScore;

    @Column(columnDefinition = "text")
    private String reasoning;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private List<String> concerns;

    @Column(name = "ai_provider")
    private String aiProvider;

    @Column(name = "cover_letter", columnDefinition = "text")
    private String coverLetter;

    private String phone;

    @Column(name = "notice_period")
    private String noticePeriod;

    @Column(name = "current_ctc")
    private String currentCtc;

    @Column(name = "expected_ctc")
    private String expectedCtc;

    @Column(name = "resume_file_name")
    private String resumeFileName;

    /** First time HR/ADMIN opened this application; null = never viewed. */
    @Column(name = "viewed_at")
    private Instant viewedAt;

    @Column(name = "viewed_by_email")
    private String viewedByEmail;

    @Column(name = "applied_at", nullable = false, updatable = false)
    private Instant appliedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected JobApplication() {
    }

    public JobApplication(UUID jobId, String jobTitle, UUID candidateId, UUID userId,
            String candidateName, String candidateEmail, Integer matchScore, String reasoning,
            List<String> concerns, String aiProvider, String coverLetter, String phone,
            String noticePeriod, String currentCtc, String expectedCtc, String resumeFileName) {
        this.id = UUID.randomUUID();
        this.jobId = jobId;
        this.jobTitle = jobTitle;
        this.candidateId = candidateId;
        this.userId = userId;
        this.candidateName = candidateName;
        this.candidateEmail = candidateEmail;
        this.status = ApplicationStatus.APPLIED;
        this.matchScore = matchScore;
        this.reasoning = reasoning;
        this.concerns = concerns;
        this.aiProvider = aiProvider;
        this.coverLetter = coverLetter;
        this.phone = phone;
        this.noticePeriod = noticePeriod;
        this.currentCtc = currentCtc;
        this.expectedCtc = expectedCtc;
        this.resumeFileName = resumeFileName;
        Instant now = Instant.now();
        this.appliedAt = now;
        this.updatedAt = now;
    }

    public void changeStatus(ApplicationStatus status) {
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getJobId() { return jobId; }
    public String getJobTitle() { return jobTitle; }
    public UUID getCandidateId() { return candidateId; }
    public UUID getUserId() { return userId; }
    public String getCandidateName() { return candidateName; }
    public String getCandidateEmail() { return candidateEmail; }
    public ApplicationStatus getStatus() { return status; }
    public Integer getMatchScore() { return matchScore; }
    public String getReasoning() { return reasoning; }
    public List<String> getConcerns() { return concerns; }
    public String getAiProvider() { return aiProvider; }
    public String getCoverLetter() { return coverLetter; }
    public String getPhone() { return phone; }
    public String getNoticePeriod() { return noticePeriod; }
    public String getCurrentCtc() { return currentCtc; }
    public String getExpectedCtc() { return expectedCtc; }
    public String getResumeFileName() { return resumeFileName; }
    public Instant getViewedAt() { return viewedAt; }
    public String getViewedByEmail() { return viewedByEmail; }
    public Instant getAppliedAt() { return appliedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
