package com.recruitflow.matching.ranking;

import com.recruitflow.common.events.Decision;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * score/reasoning/concerns come straight from the AI's RAG response. exceptionReason
 * and aiRecommendation are the deterministic layer on top (design doc Phase 5: "exception
 * logic layered on AI output") - a separate, auditable pass that doesn't depend on the
 * LLM getting judgment calls right, only on it returning the raw score/reasoning/concerns.
 */
@Entity
@Table(name = "job_candidate_match")
public class JobCandidateMatch {

    @Id
    private UUID id;

    @Column(name = "job_id", nullable = false)
    private UUID jobId;

    @Column(name = "candidate_id", nullable = false)
    private UUID candidateId;

    @Column(nullable = false)
    private int score;

    @Column(columnDefinition = "text")
    private String reasoning;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private List<String> concerns;

    @Column(name = "exception_reason")
    private String exceptionReason;

    @Enumerated(EnumType.STRING)
    @Column(name = "ai_recommendation", nullable = false)
    private AiRecommendation aiRecommendation;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /** Null = still PENDING (design doc Phase 7's feedback loop). Set once decision.made is consumed for this match. */
    @Enumerated(EnumType.STRING)
    @Column
    private Decision decision;

    /** Matching's own copy of the JD this match was scored against - needed to rebuild a RAG prompt for feedback-loop re-scoring. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "structured_jd", columnDefinition = "jsonb")
    private Map<String, Object> structuredJd;

    /** SUGGESTED (ranked shortlist) vs APPLIED (portal application). Existing rows default to SUGGESTED. */
    @Enumerated(EnumType.STRING)
    @Column(name = "match_origin", nullable = false,
        columnDefinition = "varchar(255) not null default 'SUGGESTED'")
    private MatchOrigin matchOrigin = MatchOrigin.SUGGESTED;

    /** HR pipeline stage (APPLIED..HIRED/REJECTED/WITHDRAWN); null for SUGGESTED rows and = derive from decision for APPLIED. */
    @Column(name = "pipeline_stage")
    private String pipelineStage;

    @Column(name = "updated_at")
    private Instant updatedAt;

    protected JobCandidateMatch() {
        // JPA
    }

    public JobCandidateMatch(
        UUID jobId, UUID candidateId, int score, String reasoning, List<String> concerns,
        String exceptionReason, AiRecommendation aiRecommendation, Map<String, Object> structuredJd) {
        this.id = UUID.randomUUID();
        this.jobId = jobId;
        this.candidateId = candidateId;
        this.score = score;
        this.reasoning = reasoning;
        this.concerns = concerns;
        this.exceptionReason = exceptionReason;
        this.aiRecommendation = aiRecommendation;
        this.structuredJd = structuredJd;
        this.createdAt = Instant.now();
        this.updatedAt = this.createdAt;
        // Ranking creates SUGGESTED rows: no pipeline stage until the
        // candidate actually applies (markApplied) - see MatchOrigin.
        this.matchOrigin = MatchOrigin.SUGGESTED;
        this.pipelineStage = null;
    }

    /** Portal application for this (job, candidate): enters the HR pipeline. Idempotent. */
    public void markApplied() {
        this.matchOrigin = MatchOrigin.APPLIED;
        if (this.pipelineStage == null) {
            this.pipelineStage = "APPLIED";
        }
        this.updatedAt = Instant.now();
    }

    public MatchOrigin getMatchOrigin() {
        return matchOrigin != null ? matchOrigin : MatchOrigin.SUGGESTED;
    }

    public UUID getId() {
        return id;
    }

    public UUID getJobId() {
        return jobId;
    }

    public UUID getCandidateId() {
        return candidateId;
    }

    public int getScore() {
        return score;
    }

    public String getReasoning() {
        return reasoning;
    }

    public List<String> getConcerns() {
        return concerns;
    }

    public String getExceptionReason() {
        return exceptionReason;
    }

    public AiRecommendation getAiRecommendation() {
        return aiRecommendation;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Decision getDecision() {
        return decision;
    }

    public Map<String, Object> getStructuredJd() {
        return structuredJd;
    }

    public void recordDecision(Decision decision) {
        this.decision = decision;
        this.updatedAt = Instant.now();
        // A decision on a merely-suggested candidate is recorded, but only an
        // actual applicant occupies a pipeline stage.
        if (decision != null && getMatchOrigin() == MatchOrigin.APPLIED) {
            this.pipelineStage = switch (decision) {
                case APPROVED -> "SHORTLISTED";
                case REJECTED -> "REJECTED";
                case INFO_REQUESTED -> "SCREENING";
            };
        }
    }

    public String getPipelineStage() {
        if (getMatchOrigin() != MatchOrigin.APPLIED) return null;
        if (pipelineStage != null) return pipelineStage;
        if (decision == null) return "APPLIED";
        return switch (decision) {
            case APPROVED -> "SHORTLISTED";
            case REJECTED -> "REJECTED";
            case INFO_REQUESTED -> "SCREENING";
        };
    }

    public void setPipelineStage(String pipelineStage) {
        this.pipelineStage = pipelineStage;
        this.updatedAt = Instant.now();
    }

    public Instant getUpdatedAt() {
        return updatedAt != null ? updatedAt : createdAt;
    }

    /** Used only by the feedback-loop re-score path (Phase 7) - preserves this row's id rather than delete+reinsert. */
    public void updateScore(int score, String reasoning, List<String> concerns, String exceptionReason, AiRecommendation aiRecommendation) {
        this.score = score;
        this.reasoning = reasoning;
        this.concerns = concerns;
        this.exceptionReason = exceptionReason;
        this.aiRecommendation = aiRecommendation;
    }
}
