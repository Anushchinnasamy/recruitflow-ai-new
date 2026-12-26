-- The feedback loop's re-score path (Phase 7) needs the job's structured JD to rebuild
-- a RAG prompt, and JobCandidateMatch is the natural place to keep it - it already
-- exists per (job, candidate) pair. Nullable: pre-Phase-7 rows simply won't support
-- re-scoring, which rescorePendingAfterRejection() skips gracefully - same
-- phase-boundary pattern as the orphaned Phase 2 test candidate noted in Phase 5/6.
ALTER TABLE job_candidate_match ADD COLUMN structured_jd JSONB;
