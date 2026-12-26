package com.recruitflow.matching.vector;

import java.util.Map;
import java.util.UUID;

public record CandidateSimilarity(UUID candidateId, double similarity, Map<String, Object> structured) {
}
