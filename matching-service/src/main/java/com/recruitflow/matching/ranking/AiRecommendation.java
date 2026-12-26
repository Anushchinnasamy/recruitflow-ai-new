package com.recruitflow.matching.ranking;

/** Deterministic 3-tier signal derived from how many/which exception rules fired - not an LLM call. */
public enum AiRecommendation {
    PROCEED,
    REVIEW_RECOMMENDED,
    NOT_RECOMMENDED
}
