package com.recruitflow.job;

public enum JobStatus {
    /** Just posted - structured JD saved, job.created published, Matching hasn't finished ranking yet. */
    PROCESSING,
    /** Matching Service published matching.completed for this job (wired in Phase 5). */
    READY,
    /** Manually closed - no longer accepting/ranking candidates. */
    CLOSED,
    /**
     * Matching Service exhausted its Kafka retries on job.created and published
     * ranking.failed (see RankingFailedListener) - e.g. AI Service was still
     * unreachable through every retry attempt. Distinct from PROCESSING so the UI can
     * show something actionable (retry) instead of an indefinite spinner for a job
     * that's actually stuck, not just slow.
     */
    FAILED
}
