-- Phase 7's optional feedback loop: Matching Service tracks each match's decision
-- status (set when it consumes decision.made) so it can tell "still PENDING" apart
-- from "already decided" without needing to ask Workflow Service.
ALTER TABLE job_candidate_match ADD COLUMN decision VARCHAR(30);
