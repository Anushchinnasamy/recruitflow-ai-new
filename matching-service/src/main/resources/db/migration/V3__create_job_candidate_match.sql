CREATE TABLE job_candidate_match (
    id UUID PRIMARY KEY,
    job_id UUID NOT NULL,
    candidate_id UUID NOT NULL,
    score INT NOT NULL,
    reasoning TEXT,
    concerns JSONB,
    exception_reason VARCHAR(200),
    ai_recommendation VARCHAR(30) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (job_id, candidate_id)
);

-- Serves both GET /jobs/{id}/matches (sorted by score) and the exceptions filter.
CREATE INDEX job_candidate_match_job_score_idx ON job_candidate_match (job_id, score DESC);
