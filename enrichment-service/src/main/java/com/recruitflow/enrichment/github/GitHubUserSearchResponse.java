package com.recruitflow.enrichment.github;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

record GitHubUserSearchResponse(
    @JsonProperty("total_count") int totalCount,
    List<GitHubUserSummary> items
) {
}
