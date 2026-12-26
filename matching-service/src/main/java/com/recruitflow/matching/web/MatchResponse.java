package com.recruitflow.matching.web;

import com.recruitflow.matching.ranking.JobCandidateMatch;
import java.util.List;
import java.util.UUID;

public record MatchResponse(
    UUID id,
    UUID jobId,
    UUID candidateId,
    int score,
    String reasoning,
    List<String> concerns,
    String exceptionReason,
    String aiRecommendation,
    String decision,
    String matchOrigin,
    String pipelineStage
) {

    public static MatchResponse from(JobCandidateMatch match) {
        return new MatchResponse(
            match.getId(),
            match.getJobId(),
            match.getCandidateId(),
            match.getScore(),
            match.getReasoning(),
            match.getConcerns(),
            match.getExceptionReason(),
            match.getAiRecommendation().name(),
            match.getDecision() != null ? match.getDecision().name() : null,
            match.getMatchOrigin().name(),
            match.getPipelineStage()
        );
    }
}
