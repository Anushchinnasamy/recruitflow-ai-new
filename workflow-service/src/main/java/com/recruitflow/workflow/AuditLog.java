package com.recruitflow.workflow;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Separate from MatchDecision on purpose (design doc Phase 7 lists both tables):
 * MatchDecision is queryable current *state* (one row per match, "is this decided
 * yet"); AuditLog is an immutable append-only trail of *actions taken*, never updated.
 * Only decisions populate it today, but the shape doesn't assume that stays true.
 */
@Entity
@Table(name = "audit_log")
public class AuditLog {

    @Id
    private UUID id;

    @Column(name = "job_id", nullable = false)
    private UUID jobId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(nullable = false)
    private String action;

    @Column(nullable = false)
    private String actor;

    @Column(columnDefinition = "text")
    private String details;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected AuditLog() {
        // JPA
    }

    public AuditLog(UUID jobId, UUID matchId, String action, String actor, String details) {
        this.id = UUID.randomUUID();
        this.jobId = jobId;
        this.matchId = matchId;
        this.action = action;
        this.actor = actor;
        this.details = details;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getJobId() {
        return jobId;
    }

    public UUID getMatchId() {
        return matchId;
    }

    public String getAction() {
        return action;
    }

    public String getActor() {
        return actor;
    }

    public String getDetails() {
        return details;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
