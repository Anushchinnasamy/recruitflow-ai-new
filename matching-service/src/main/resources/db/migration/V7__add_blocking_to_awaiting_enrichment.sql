-- Distinguishes the original deficit gate (blocking=true: ranking can't proceed until
-- resolved - see RankingService.rankJob) from the newer post-ranking "shortlist came
-- back weak, want to search externally too?" advisory case (blocking=false: the job
-- already has a real, if weak, shortlist and isn't parked on anything).
ALTER TABLE awaiting_enrichment ADD COLUMN blocking BOOLEAN NOT NULL DEFAULT true;
