package com.recruitflow.enrichment.github;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubUserDetail(
    String login,
    String name,
    String email,
    String location,
    String company,
    String bio,
    @JsonProperty("created_at") Instant createdAt
) {
}
