package com.recruitflow.matching.web;

import com.recruitflow.matching.MatchingService;
import com.recruitflow.matching.vector.CandidateSimilarity;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Matching Service", description = "Vector search over candidate embeddings, kept in sync via candidate.created/updated events")
@RestController
public class MatchingController {

    private final MatchingService matchingService;
    private final int defaultTopK;

    public MatchingController(
        MatchingService matchingService,
        @Value("${matching.search.default-top-k}") int defaultTopK) {
        this.matchingService = matchingService;
        this.defaultTopK = defaultTopK;
    }

    @PostMapping("/search")
    public List<SearchMatch> search(@RequestBody SearchRequest request) {
        if (request.jdText() == null || request.jdText().isBlank()) {
            throw new IllegalArgumentException("jdText must not be blank");
        }
        int topK = request.topK() != null ? request.topK() : defaultTopK;
        List<CandidateSimilarity> results = matchingService.search(request.jdText(), topK);
        return results.stream().map(r -> new SearchMatch(r.candidateId(), r.similarity())).toList();
    }

    /**
     * One-time catch-up endpoint (design doc Phase 3: "Backfill the 50 seeded candidates -
     * replay events or a one-time backfill endpoint"). Safe to call repeatedly - each
     * candidate's vector upsert is idempotent.
     */
    @PostMapping("/backfill")
    public BackfillResult backfill() {
        return new BackfillResult(matchingService.backfill());
    }
}
