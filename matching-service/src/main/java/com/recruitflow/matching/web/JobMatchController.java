package com.recruitflow.matching.web;

import com.recruitflow.common.web.PagedResult;
import com.recruitflow.matching.ranking.RankingService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Matching Service - Rankings", description = "RAG-ranked matches and flagged exceptions per job")
@RestController
public class JobMatchController {

    private final RankingService rankingService;

    public JobMatchController(RankingService rankingService) {
        this.rankingService = rankingService;
    }

    @GetMapping("/jobs/{jobId}/matches")
    public PagedResult<MatchResponse> matches(
        @PathVariable UUID jobId, @PageableDefault(size = 20) Pageable pageable) {
        return PagedResult.from(rankingService.getMatches(jobId, pageable), MatchResponse::from);
    }

    @GetMapping("/jobs/{jobId}/exceptions")
    public PagedResult<MatchResponse> exceptions(
        @PathVariable UUID jobId, @PageableDefault(size = 20) Pageable pageable) {
        return PagedResult.from(rankingService.getExceptions(jobId, pageable), MatchResponse::from);
    }

    /** Needed by Workflow Service (Phase 7): resolving a matchId to its jobId/candidateId before recording a decision. */
    @GetMapping("/matches/{matchId}")
    public MatchResponse getMatch(@PathVariable UUID matchId) {
        return MatchResponse.from(rankingService.getMatch(matchId));
    }

    /** Polled by the frontend to know whether a PROCESSING job is actually parked waiting on an HR/admin sourcing decision. */
    @GetMapping("/jobs/{jobId}/awaiting-enrichment")
    public AwaitingEnrichmentResponse awaitingEnrichment(@PathVariable UUID jobId) {
        var awaiting = rankingService.getAwaitingEnrichment(jobId);
        return awaiting != null ? AwaitingEnrichmentResponse.from(awaiting) : AwaitingEnrichmentResponse.notAwaiting();
    }
}
