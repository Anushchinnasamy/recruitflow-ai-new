package com.recruitflow.matching.web;

import com.recruitflow.matching.ranking.AiRecommendation;
import com.recruitflow.matching.ranking.JobCandidateMatch;
import com.recruitflow.matching.ranking.JobCandidateMatchRepository;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal: a careers-portal application joins the job's match pipeline. Upserts the
 * single (job, candidate) row - existing matches for the job are never wiped, and an
 * existing HR decision on the row is preserved.
 */
@Tag(name = "Matching Service - Application Score", description = "Internal portal-application pipeline sync")
@RestController
public class ApplicationScoreController {

    private final JobCandidateMatchRepository repository;

    public ApplicationScoreController(JobCandidateMatchRepository repository) {
        this.repository = repository;
    }

    public record ApplicationScoreRequest(
        UUID jobId,
        UUID candidateId,
        Integer score,
        String reasoning,
        List<String> concerns,
        Map<String, Object> structuredJd
    ) {
    }

    @PostMapping("/matches/application-score")
    @Transactional
    public MatchResponse applicationScore(@RequestBody ApplicationScoreRequest request) {
        if (request == null || request.jobId() == null || request.candidateId() == null) {
            throw new IllegalArgumentException("jobId and candidateId are required");
        }
        int score = Math.max(0, Math.min(100, request.score() != null ? request.score() : 0));
        AiRecommendation recommendation = score >= 70 ? AiRecommendation.PROCEED
            : score >= 45 ? AiRecommendation.REVIEW_RECOMMENDED
            : AiRecommendation.NOT_RECOMMENDED;
        JobCandidateMatch match = repository
            .findByJobIdAndCandidateId(request.jobId(), request.candidateId())
            .map(existing -> {
                existing.updateScore(score, request.reasoning(),
                    request.concerns() != null ? request.concerns() : List.of(),
                    existing.getExceptionReason(), recommendation);
                // A previously SUGGESTED candidate who now applied joins the pipeline.
                existing.markApplied();
                return existing;
            })
            .orElseGet(() -> {
                JobCandidateMatch created = new JobCandidateMatch(
                    request.jobId(), request.candidateId(), score, request.reasoning(),
                    request.concerns() != null ? request.concerns() : List.of(),
                    null, recommendation,
                    request.structuredJd() != null ? request.structuredJd() : Map.of());
                created.markApplied();
                return created;
            });
        return MatchResponse.from(repository.save(match));
    }
}
