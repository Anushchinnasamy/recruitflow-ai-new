package com.recruitflow.candidate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Source of truth for candidate profiles (design doc section 1). No vector column here
 * on purpose - vectors live in Matching Service's own DB, synced via candidate.created /
 * candidate.updated events. "structured" is deliberately jsonb, not fixed columns: the
 * shape (skills, years_exp, seniority, location, current_role) is exactly what the LLM
 * extracts later and what varies most as the project evolves.
 */
@Entity
@Table(name = "candidates", uniqueConstraints = @UniqueConstraint(columnNames = {"source", "external_ref"}))
public class Candidate {

    @Id
    private UUID id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String email;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CandidateSource source;

    @Column(name = "external_ref", nullable = false)
    private String externalRef;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> structured;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Candidate() {
        // JPA
    }

    public Candidate(String name, String email, CandidateSource source, String externalRef,
        Map<String, Object> structured) {
        this.id = UUID.randomUUID();
        this.name = name;
        this.email = email;
        this.source = source;
        this.externalRef = externalRef;
        this.structured = structured;
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    // Timestamps are set here in application code, not via @PrePersist/@PreUpdate:
    // those callbacks only fire at flush/commit time, which for a @Transactional
    // service method happens when the method returns - after the response DTO has
    // already been built from this in-memory object. Setting them explicitly means
    // the caller sees correct values immediately, not stale/null ones.
    public void update(String name, String email, Map<String, Object> structured) {
        this.name = name;
        this.email = email;
        this.structured = structured;
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getEmail() {
        return email;
    }

    public CandidateSource getSource() {
        return source;
    }

    public String getExternalRef() {
        return externalRef;
    }

    public Map<String, Object> getStructured() {
        return structured;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
