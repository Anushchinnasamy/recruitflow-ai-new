package com.recruitflow.matching.ranking;

import java.util.List;
import java.util.Map;
import java.util.UUID;

record ScoredCandidate(
    UUID candidateId,
    Map<String, Object> structured,
    int score,
    String reasoning,
    List<String> concerns
) {
}
