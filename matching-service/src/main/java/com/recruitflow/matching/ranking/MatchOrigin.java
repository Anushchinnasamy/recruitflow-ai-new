package com.recruitflow.matching.ranking;

/**
 * How a (job, candidate) match row came to exist. SUGGESTED = ranking put the
 * candidate on the job's shortlist; they never applied, so they are not in the
 * HR pipeline or its analytics (pipelineStage stays null). APPLIED = the
 * candidate actually applied through the careers portal (ApplicationScore
 * upsert), which is the only origin the pipeline board counts.
 */
public enum MatchOrigin {
    SUGGESTED,
    APPLIED
}
