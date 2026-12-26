-- Tracks jobs whose internal candidate pool was too small (Phase 5's threshold check).
-- Re-checked whenever a new candidate arrives (CandidateCreatedListener) and swept by a
-- scheduled timeout job (EnrichmentTimeoutChecker) - see RankingService for both paths.
CREATE TABLE awaiting_enrichment (
    job_id UUID PRIMARY KEY,
    structured_jd JSONB NOT NULL,
    candidate_threshold INT NOT NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
