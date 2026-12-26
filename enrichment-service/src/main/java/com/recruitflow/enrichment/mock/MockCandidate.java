package com.recruitflow.enrichment.mock;

import java.util.Map;

public record MockCandidate(String name, String email, String externalRef, Map<String, Object> structured) {
}
