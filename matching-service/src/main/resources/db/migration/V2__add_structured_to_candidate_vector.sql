-- Phase 3 deliberately kept this table to "minimal fields" (candidateId + vector).
-- Phase 5's RAG ranking loop needs the candidate's profile text to build a scoring
-- prompt, and re-fetching it from Candidate Service per candidate on every ranking run
-- would be chatty and defeat the point of Matching keeping "its own copy of what it
-- needs" (design doc section 5). candidate.created/updated events already carry the
-- profile, so store it here too instead of adding a sync call into the hot path.
-- Nullable: existing rows from before this migration won't have it until re-backfilled.
ALTER TABLE candidate_vector ADD COLUMN structured jsonb;
