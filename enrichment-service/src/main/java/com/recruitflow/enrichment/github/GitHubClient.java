package com.recruitflow.enrichment.github;

import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class GitHubClient {

    private static final Logger log = LoggerFactory.getLogger(GitHubClient.class);

    private final RestClient restClient;
    private final String token;

    public GitHubClient(RestClient githubRestClient, @Value("${github.token}") String token) {
        this.restClient = githubRestClient;
        this.token = token;
    }

    /**
     * "language:{skill}" finds users whose repos are primarily in that language - the
     * simplest reasonable proxy for skill search GitHub's user-search API supports.
     * Multiple language: qualifiers AND together (overly restrictive), so this only
     * ever searches on one skill at a time - the caller picks which.
     */
    public List<String> searchUserLogins(String skill, int limit) {
        GitHubUserSearchResponse response = restClient.get()
            .uri(uriBuilder -> uriBuilder.path("/search/users")
                .queryParam("q", "language:" + skill)
                .queryParam("per_page", limit)
                .build())
            .headers(this::authHeader)
            .retrieve()
            .body(GitHubUserSearchResponse.class);

        if (response == null || response.items() == null) {
            return List.of();
        }
        return response.items().stream().map(GitHubUserSummary::login).toList();
    }

    /** core API rate limit (60/hr unauthenticated), separate from the search bucket. */
    public Optional<GitHubUserDetail> getUserDetail(String login) {
        try {
            return Optional.ofNullable(restClient.get()
                .uri("/users/{login}", login)
                .headers(this::authHeader)
                .retrieve()
                .body(GitHubUserDetail.class));
        } catch (Exception e) {
            log.warn("Failed to fetch GitHub user detail for login={}: {}", login, e.getMessage());
            return Optional.empty();
        }
    }

    private void authHeader(org.springframework.http.HttpHeaders headers) {
        if (token != null && !token.isBlank()) {
            headers.setBearerAuth(token);
        }
    }
}
