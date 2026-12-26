package com.recruitflow.enrichment.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.io.InputStream;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * The "mock external DB" the build plan calls for - a small fixed pool standing in for
 * a second real external source, so enrichment doesn't depend entirely on GitHub being
 * reachable/within rate limit. Finite by nature: repeatedly enriching for the same skill
 * will eventually re-surface the same mock candidates, which Candidate Service's
 * (source, external_ref) dedup then correctly no-ops on - not a bug, just the natural
 * limit of a small fixture pool.
 */
@Component
public class MockExternalCandidateSource {

    private static final String FILE = "mock/external-candidates.json";

    private final ObjectMapper objectMapper;
    private List<MockCandidate> candidates;

    public MockExternalCandidateSource(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @PostConstruct
    void load() {
        try (InputStream in = new ClassPathResource(FILE).getInputStream()) {
            candidates = objectMapper.readValue(in,
                objectMapper.getTypeFactory().constructCollectionType(List.class, MockCandidate.class));
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load mock external candidates: " + FILE, e);
        }
    }

    /** Prefers candidates whose skills overlap the request, pads with whatever's left if not enough. */
    @SuppressWarnings("unchecked")
    public List<MockCandidate> find(List<String> skills, int limit) {
        Set<String> wanted = skills.stream().map(s -> s.toLowerCase(Locale.ROOT)).collect(java.util.stream.Collectors.toSet());

        return candidates.stream()
            .sorted(Comparator.comparingInt((MockCandidate c) -> overlapCount(c, wanted)).reversed())
            .limit(limit)
            .toList();
    }

    @SuppressWarnings("unchecked")
    private int overlapCount(MockCandidate candidate, Set<String> wanted) {
        Object skills = candidate.structured().get("skills");
        if (!(skills instanceof List<?> list)) {
            return 0;
        }
        return (int) list.stream()
            .map(s -> String.valueOf(s).toLowerCase(Locale.ROOT))
            .filter(wanted::contains)
            .count();
    }
}
