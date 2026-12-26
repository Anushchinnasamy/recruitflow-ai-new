package com.recruitflow.matching.ranking;

import com.recruitflow.matching.CandidateTextFormatter;
import com.recruitflow.matching.JdTextFormatter;
import com.recruitflow.matching.client.AiServiceClient;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.recruitflow.matching.vector.CandidateVectorRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

/**
 * Split out from RankingService for two reasons, both found by actually running this
 * against 78 pending candidates, not just reasoning about it:
 *
 * 1. @Async only works through a real Spring proxy call - a method invoked via
 *    AfterCommit.run(() -> this.someMethod()) is a plain `this` call that bypasses
 *    AOP entirely, same self-invocation gotcha as @Transactional. Putting the work in
 *    a separate bean and calling it from RankingService (a genuine cross-bean call)
 *    makes @Async actually take effect, moving the slow work off the Kafka listener
 *    thread instead of blocking it for potentially minutes.
 *
 * 2. On this machine, running the full rescore loop crashed the JVM under memory
 *    pressure (6 concurrent services + Postgres + Kafka + a local LLM on 8GB RAM) with
 *    zero of 78 candidates processed. maxCandidates bounds the blast radius of one
 *    HR rejection - a real, demonstrated constraint, not a hypothetical one.
 */
@Component
public class FeedbackRescoreExecutor {

    private static final Logger log = LoggerFactory.getLogger(FeedbackRescoreExecutor.class);

    private final JobCandidateMatchRepository matchRepository;
    private final CandidateVectorRepository vectorRepository;
    private final AiServiceClient aiServiceClient;
    private final JdTextFormatter jdTextFormatter;
    private final CandidateTextFormatter candidateTextFormatter;
    private final ExceptionRuleEngine exceptionRuleEngine;
    private final int maxCandidates;

    public FeedbackRescoreExecutor(
        JobCandidateMatchRepository matchRepository,
        CandidateVectorRepository vectorRepository,
        AiServiceClient aiServiceClient,
        JdTextFormatter jdTextFormatter,
        CandidateTextFormatter candidateTextFormatter,
        ExceptionRuleEngine exceptionRuleEngine,
        @Value("${matching.feedback.max-rescore-candidates}") int maxCandidates) {
        this.matchRepository = matchRepository;
        this.vectorRepository = vectorRepository;
        this.aiServiceClient = aiServiceClient;
        this.jdTextFormatter = jdTextFormatter;
        this.candidateTextFormatter = candidateTextFormatter;
        this.exceptionRuleEngine = exceptionRuleEngine;
        this.maxCandidates = maxCandidates;
    }

    @Async
    public void rescorePendingAfterRejection(java.util.UUID jobId, String rejectionReasoning) {
        List<JobCandidateMatch> pending = matchRepository.findByJobIdAndDecisionIsNull(jobId);
        if (pending.isEmpty()) {
            return;
        }
        if (pending.size() > maxCandidates) {
            log.info("job {} rejection feedback: {} pending candidates exceeds cap ({}), rescoring the first {} only",
                jobId, pending.size(), maxCandidates, maxCandidates);
            pending = pending.subList(0, maxCandidates);
        }
        log.info("job {} rejection feedback: re-scoring {} still-pending candidates (async)", jobId, pending.size());

        for (JobCandidateMatch match : pending) {
            if (match.getStructuredJd() == null) {
                // Pre-Phase-7 row (before structured_jd was captured) - no JD copy to
                // rebuild a prompt from, so it's left as-is rather than guessed at.
                continue;
            }
            Map<String, Object> candidateStructured = vectorRepository.findStructuredByCandidateId(match.getCandidateId())
                .orElse(Map.of());
            String jdText = jdTextFormatter.toEmbeddableText(match.getStructuredJd());
            String candidateText = candidateTextFormatter.toEmbeddableText(candidateStructured);
            Map<String, Object> aiResult = aiServiceClient.completeJson(
                RagScoringPrompt.build(jdText, candidateText, rejectionReasoning));

            int score = extractScore(aiResult, match.getCandidateId());
            String reasoning = extractReasoning(aiResult);
            List<String> concerns = extractConcerns(aiResult);
            // batchSize=1 deliberately disables the score-outlier rule (see
            // ExceptionRuleEngine) - not meaningful when re-scoring one candidate at a
            // time outside the original batch.
            List<String> reasons = exceptionRuleEngine.evaluate(match.getStructuredJd(), candidateStructured, score, score, 0, 1);
            AiRecommendation recommendation = exceptionRuleEngine.recommend(reasons);
            String exceptionReason = reasons.isEmpty() ? null : String.join(",", reasons);

            match.updateScore(score, reasoning, concerns, exceptionReason, recommendation);
            matchRepository.save(match);
        }
        log.info("job {} rejection feedback: re-scoring complete", jobId);
    }

    private int extractScore(Map<String, Object> aiResult, java.util.UUID candidateId) {
        Object score = aiResult.get("score");
        if (score instanceof Number n) {
            return n.intValue();
        }
        log.warn("AI RAG response missing/invalid 'score' for candidateId={}, defaulting to 0: {}", candidateId, aiResult);
        return 0;
    }

    private String extractReasoning(Map<String, Object> aiResult) {
        Object reasoning = aiResult.get("reasoning");
        return reasoning != null ? reasoning.toString() : "";
    }

    private List<String> extractConcerns(Map<String, Object> aiResult) {
        Object concerns = aiResult.get("concerns");
        if (concerns instanceof List<?> list) {
            return list.stream().map(String::valueOf).toList();
        }
        return List.of();
    }
}
