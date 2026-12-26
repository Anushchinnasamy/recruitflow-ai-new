package com.recruitflow.workflow;

import com.recruitflow.common.events.EnrichmentDecision;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * One row per external-sourcing decision HR/admin ever made. Deliberately NOT unique
 * on job_id (unlike MatchDecision) - a job can hit the approval gate more than once
 * over its life: once for an outright deficit, and separately, later, if a healthy-
 * sized but weak shortlist offers external sourcing too (see RankingService's
 * blocking vs. advisory awaiting_enrichment rows). This is an append-only log, same
 * spirit as AuditLog, just scoped to this one decision type.
 */
@Entity
@Table(name = "enrichment_approval")
public class EnrichmentApproval {

    @Id
    private UUID id;

    @Column(name = "job_id", nullable = false)
    private UUID jobId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EnrichmentDecision decision;

    @Column(nullable = false)
    private String actor;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected EnrichmentApproval() {
        // JPA
    }

    public EnrichmentApproval(UUID jobId, EnrichmentDecision decision, String actor) {
        this.id = UUID.randomUUID();
        this.jobId = jobId;
        this.decision = decision;
        this.actor = actor;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getJobId() {
        return jobId;
    }

    public EnrichmentDecision getDecision() {
        return decision;
    }

    public String getActor() {
        return actor;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
