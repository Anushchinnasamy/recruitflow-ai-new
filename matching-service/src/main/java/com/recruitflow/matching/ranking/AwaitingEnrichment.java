package com.recruitflow.matching.ranking;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "awaiting_enrichment")
public class AwaitingEnrichment {

    @Id
    @Column(name = "job_id")
    private UUID jobId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "structured_jd", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> structuredJd;

    @Column(name = "candidate_threshold", nullable = false)
    private int candidateThreshold;

    @Column(name = "requested_at", nullable = false, updatable = false)
    private Instant requestedAt;

    /** true = ranking can't proceed until resolved (deficit gate). false = advisory: job already has a real shortlist, this is just an offer. */
    @Column(nullable = false)
    private boolean blocking;

    /** Advisory rows only - null while open, set once HR decides. Kept as a tombstone (never deleted) so a retroactively-recomputed offer doesn't resurface after HR already said yes/no. Blocking rows never use this - they're deleted outright once actually resolved. */
    @Column(name = "resolved_at")
    private Instant resolvedAt;

    protected AwaitingEnrichment() {
        // JPA
    }

    public AwaitingEnrichment(UUID jobId, Map<String, Object> structuredJd, int candidateThreshold, boolean blocking) {
        this.jobId = jobId;
        this.structuredJd = structuredJd;
        this.candidateThreshold = candidateThreshold;
        this.requestedAt = Instant.now();
        this.blocking = blocking;
    }

    public UUID getJobId() {
        return jobId;
    }

    public Map<String, Object> getStructuredJd() {
        return structuredJd;
    }

    public int getCandidateThreshold() {
        return candidateThreshold;
    }

    public Instant getRequestedAt() {
        return requestedAt;
    }

    public boolean isBlocking() {
        return blocking;
    }

    public boolean isResolved() {
        return resolvedAt != null;
    }

    public void markResolved() {
        this.resolvedAt = Instant.now();
    }
}
