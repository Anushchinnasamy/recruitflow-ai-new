package com.recruitflow.job;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * JD lifecycle (design doc section 1). `structured` shape (skills[], years_exp,
 * seniority, location, title) deliberately mirrors Candidate's structured schema - not
 * because they're compared field-by-field (matching happens on embeddings), but because
 * having both sides speak the same vocabulary makes the exception rules in Phase 5
 * (skill-gap, overqualified, etc.) far simpler to write.
 */
@Entity
@Table(name = "jobs")
public class Job {

    @Id
    private UUID id;

    @Column(name = "raw_jd", nullable = false, columnDefinition = "text")
    private String rawJd;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> structured;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private JobStatus status;

    @Column(name = "candidate_threshold", nullable = false)
    private int candidateThreshold;

    /**
     * Notification addendum section 3.3: real platforms are often quiet about
     * rejections, so sending a REJECTED-decision email to the candidate is opt-in per
     * job rather than always-on - also avoids leaking internal scoring reasoning
     * (e.g. "career gap flagged") straight to a candidate.
     */
    // columnDefinition carries an explicit DEFAULT so Hibernate's ddl-auto=update
    // ALTER TABLE succeeds against a table that already has rows (Postgres rejects a
    // bare NOT NULL ADD COLUMN with no default on non-empty tables) - hit live adding
    // this column to a jobs table already populated from earlier phase testing.
    @Column(name = "send_rejection_emails", nullable = false, columnDefinition = "boolean not null default false")
    private boolean sendRejectionEmails;

    /** Annual salary band (whole currency units, e.g. 1200000 = 12 LPA in INR). Nullable: not every JD states one. */
    @Column(name = "salary_min")
    private Long salaryMin;

    @Column(name = "salary_max")
    private Long salaryMax;

    @Column(name = "salary_currency", nullable = false, columnDefinition = "varchar(3) not null default 'INR'")
    private String salaryCurrency = "INR";

    /** Annual fixed / variable components of the package, when HR breaks them out. */
    @Column(name = "salary_fixed")
    private Long salaryFixed;

    @Column(name = "salary_variable")
    private Long salaryVariable;

    @Column(columnDefinition = "text")
    private String benefits;

    /** False = careers portal must not show the amounts (HR/admin views still do). */
    @Column(name = "salary_disclosed", nullable = false, columnDefinition = "boolean not null default true")
    private boolean salaryDisclosed = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    /** Set on FAILED (RankingFailedListener), cleared on any retry - nullable, most jobs never touch this column. */
    @Column(name = "failure_reason", columnDefinition = "text")
    private String failureReason;

    protected Job() {
        // JPA
    }

    public Job(String rawJd, Map<String, Object> structured, int candidateThreshold, boolean sendRejectionEmails) {
        this.id = UUID.randomUUID();
        this.rawJd = rawJd;
        this.structured = structured;
        this.status = JobStatus.PROCESSING;
        this.candidateThreshold = candidateThreshold;
        this.sendRejectionEmails = sendRejectionEmails;
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void markReady() {
        this.status = JobStatus.READY;
        this.updatedAt = Instant.now();
    }

    public void close() {
        this.status = JobStatus.CLOSED;
        this.updatedAt = Instant.now();
    }

    public void markFailed(String reason) {
        this.status = JobStatus.FAILED;
        this.failureReason = reason;
        this.updatedAt = Instant.now();
    }

    /** Used by the manual retry-ranking action - only valid from PROCESSING (stuck) or FAILED, enforced in JobService. */
    public void resetToProcessing() {
        this.status = JobStatus.PROCESSING;
        this.failureReason = null;
        this.updatedAt = Instant.now();
    }

    public void update(String rawJd, Map<String, Object> structured, Integer candidateThreshold,
                       Boolean sendRejectionEmails, JobStatus status) {
        if (rawJd != null && !rawJd.isBlank()) this.rawJd = rawJd;
        if (structured != null && !structured.isEmpty()) this.structured = structured;
        if (candidateThreshold != null) this.candidateThreshold = candidateThreshold;
        if (sendRejectionEmails != null) this.sendRejectionEmails = sendRejectionEmails;
        if (status != null) this.status = status;
        this.updatedAt = Instant.now();
    }

    /**
     * Partial salary update: null means "leave unchanged" (same convention as
     * update()), so a band cannot be cleared back to null through the API.
     * The merged result is validated before anything is assigned, so a
     * rejected update never leaves the entity half-mutated.
     */
    public void updateSalary(Long salaryMin, Long salaryMax, String salaryCurrency,
                             Long salaryFixed, Long salaryVariable, String benefits,
                             Boolean salaryDisclosed) {
        Long min = salaryMin != null ? salaryMin : this.salaryMin;
        Long max = salaryMax != null ? salaryMax : this.salaryMax;
        String currency = normalizeCurrency(salaryCurrency != null ? salaryCurrency : this.salaryCurrency);
        Long fixed = salaryFixed != null ? salaryFixed : this.salaryFixed;
        Long variable = salaryVariable != null ? salaryVariable : this.salaryVariable;
        String mergedBenefits = benefits != null ? benefits.trim() : this.benefits;
        validateSalary(min, max, currency, fixed, variable, mergedBenefits);
        this.salaryMin = min;
        this.salaryMax = max;
        this.salaryCurrency = currency;
        this.salaryFixed = fixed;
        this.salaryVariable = variable;
        this.benefits = mergedBenefits != null && mergedBenefits.isBlank() ? null : mergedBenefits;
        if (salaryDisclosed != null) this.salaryDisclosed = salaryDisclosed;
        this.updatedAt = Instant.now();
    }

    /** Create-time validation + defaults, shared with updateSalary's merged check. */
    public static void validateSalary(Long salaryMin, Long salaryMax, String salaryCurrency,
                                      Long salaryFixed, Long salaryVariable, String benefits) {
        requireNonNegative("salaryMin", salaryMin);
        requireNonNegative("salaryMax", salaryMax);
        requireNonNegative("salaryFixed", salaryFixed);
        requireNonNegative("salaryVariable", salaryVariable);
        if (salaryMin != null && salaryMax != null && salaryMin > salaryMax) {
            throw new IllegalArgumentException("salaryMin must not exceed salaryMax");
        }
        if (salaryCurrency != null && !salaryCurrency.isBlank()
                && !salaryCurrency.trim().matches("[A-Za-z]{3}")) {
            throw new IllegalArgumentException("salaryCurrency must be a 3-letter currency code (e.g. INR)");
        }
        if (benefits != null && benefits.length() > 4000) {
            throw new IllegalArgumentException("benefits must be 4000 characters or fewer");
        }
    }

    public static String normalizeCurrency(String salaryCurrency) {
        return salaryCurrency == null || salaryCurrency.isBlank()
            ? "INR" : salaryCurrency.trim().toUpperCase(java.util.Locale.ROOT);
    }

    private static void requireNonNegative(String field, Long value) {
        if (value != null && value < 0) {
            throw new IllegalArgumentException(field + " must not be negative");
        }
    }

    public UUID getId() {
        return id;
    }

    public String getRawJd() {
        return rawJd;
    }

    public Map<String, Object> getStructured() {
        return structured;
    }

    public JobStatus getStatus() {
        return status;
    }

    public int getCandidateThreshold() {
        return candidateThreshold;
    }

    public boolean isSendRejectionEmails() {
        return sendRejectionEmails;
    }

    public Long getSalaryMin() {
        return salaryMin;
    }

    public Long getSalaryMax() {
        return salaryMax;
    }

    public String getSalaryCurrency() {
        return salaryCurrency != null ? salaryCurrency : "INR";
    }

    public Long getSalaryFixed() {
        return salaryFixed;
    }

    public Long getSalaryVariable() {
        return salaryVariable;
    }

    public String getBenefits() {
        return benefits;
    }

    public boolean isSalaryDisclosed() {
        return salaryDisclosed;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public String getFailureReason() {
        return failureReason;
    }
}
