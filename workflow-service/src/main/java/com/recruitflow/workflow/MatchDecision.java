package com.recruitflow.workflow;

import com.recruitflow.common.events.Decision;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;

/**
 * One row per decided match - no row yet means PENDING (design doc Phase 5/7's
 * feedback loop reads "still pending" the same way, on Matching Service's own copy).
 * matchId is UNIQUE: a match is decided once. Changing your mind isn't a Phase 7
 * feature - not asked for, and re-deciding would need to explicitly undo/re-fire
 * decision.made, which has real ripple effects (the feedback loop already re-scores
 * other candidates on a rejection).
 */
@Entity
@Table(name = "decision", uniqueConstraints = @UniqueConstraint(columnNames = "match_id"))
public class MatchDecision {

    @Id
    private UUID id;

    @Column(name = "match_id", nullable = false)
    private UUID matchId;

    @Column(name = "job_id", nullable = false)
    private UUID jobId;

    @Column(name = "candidate_id", nullable = false)
    private UUID candidateId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Decision decision;

    @Column(name = "hr_notes", columnDefinition = "text")
    private String hrNotes;

    @Column(nullable = false)
    private String actor;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected MatchDecision() {
        // JPA
    }

    public MatchDecision(UUID matchId, UUID jobId, UUID candidateId, Decision decision, String hrNotes, String actor) {
        this.id = UUID.randomUUID();
        this.matchId = matchId;
        this.jobId = jobId;
        this.candidateId = candidateId;
        this.decision = decision;
        this.hrNotes = hrNotes;
        this.actor = actor;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getMatchId() {
        return matchId;
    }

    public UUID getJobId() {
        return jobId;
    }

    public UUID getCandidateId() {
        return candidateId;
    }

    public Decision getDecision() {
        return decision;
    }

    public String getHrNotes() {
        return hrNotes;
    }

    public String getActor() {
        return actor;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
