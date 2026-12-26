package com.recruitflow.enrichment;

import com.recruitflow.enrichment.event.CandidateDiscoveredPublisher;
import com.recruitflow.enrichment.github.GitHubClient;
import com.recruitflow.enrichment.github.GitHubRateLimiter;
import com.recruitflow.enrichment.github.GitHubUserDetail;
import com.recruitflow.enrichment.mock.MockExternalCandidateSource;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class EnrichmentService {

    private static final Logger log = LoggerFactory.getLogger(EnrichmentService.class);

    private final GitHubClient githubClient;
    private final GitHubRateLimiter rateLimiter;
    private final MockExternalCandidateSource mockSource;
    private final CandidateNormalizer normalizer;
    private final CandidateDiscoveredPublisher publisher;
    private final int maxGithubCandidates;

    public EnrichmentService(
        GitHubClient githubClient,
        GitHubRateLimiter rateLimiter,
        MockExternalCandidateSource mockSource,
        CandidateNormalizer normalizer,
        CandidateDiscoveredPublisher publisher,
        @Value("${enrichment.max-github-candidates-per-request}") int maxGithubCandidates) {
        this.githubClient = githubClient;
        this.rateLimiter = rateLimiter;
        this.mockSource = mockSource;
        this.normalizer = normalizer;
        this.publisher = publisher;
        this.maxGithubCandidates = maxGithubCandidates;
    }

    public void enrich(String jobId, List<String> skills, int deficit) {
        List<Map<String, Object>> profiles = new ArrayList<>();

        String primarySkill = skills.isEmpty() ? null : skills.get(0);
        int githubTarget = Math.min(deficit, maxGithubCandidates);
        int githubFound = 0;
        if (primarySkill != null && githubTarget > 0) {
            List<Map<String, Object>> fromGithub = fetchFromGitHub(primarySkill, githubTarget);
            profiles.addAll(fromGithub);
            githubFound = fromGithub.size();
        }

        int stillNeeded = deficit - profiles.size();
        int mockFound = 0;
        if (stillNeeded > 0) {
            List<Map<String, Object>> fromMock = mockSource.find(skills, stillNeeded).stream()
                .map(normalizer::fromMock)
                .toList();
            profiles.addAll(fromMock);
            mockFound = fromMock.size();
        }

        profiles.forEach(publisher::publish);
        log.info("enrichment for jobId={} complete: github={} mock={} totalPublished={} (deficit was {})",
            jobId, githubFound, mockFound, profiles.size(), deficit);
    }

    private List<Map<String, Object>> fetchFromGitHub(String skill, int target) {
        if (!rateLimiter.tryAcquire()) {
            return List.of();
        }
        try {
            List<String> logins = githubClient.searchUserLogins(skill, target);
            List<Map<String, Object>> profiles = new ArrayList<>();
            for (String login : logins) {
                Optional<GitHubUserDetail> detail = githubClient.getUserDetail(login);
                detail.ifPresent(d -> profiles.add(normalizer.fromGitHub(d, skill)));
            }
            return profiles;
        } catch (Exception e) {
            log.warn("GitHub search failed for skill={}, falling back to mock source: {}", skill, e.getMessage());
            return List.of();
        }
    }
}
