CREATE EXTENSION IF NOT EXISTS vector;

-- Minimal fields on purpose (design doc section 1): candidate *facts* live in Candidate
-- Service, this table only holds what Matching needs for similarity search.
CREATE TABLE candidate_vector (
    candidate_id UUID PRIMARY KEY,
    embedding vector(768) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX candidate_vector_embedding_hnsw_idx
    ON candidate_vector
    USING hnsw (embedding vector_cosine_ops);
