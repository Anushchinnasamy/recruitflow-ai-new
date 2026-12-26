package com.recruitflow.matching.ranking;

import com.recruitflow.common.events.Decision;
import com.recruitflow.common.events.EnrichmentDecision;
import com.recruitflow.common.exception.NotFoundException;
import com.recruitflow.common.transaction.AfterCommit;
import com.recruitflow.matching.CandidateTextFormatter;
import com.recruitflow.matching.JdTextFormatter;
import com.recruitflow.matching.client.AiServiceClient;
import com.recruitflow.matching.client.CandidateServiceClient;
import com.recruitflow.matching.client.CandidateSummary;
import com.recruitflow.matching.event.MatchingEventPublisher;
import com.recruitflow.matching.vector.CandidateSimilarity;
import com.recruitflow.matching.vector.CandidateVectorRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The real RAG pipeline (design doc Phase 5): retrieve (pgvector top-K) -> augment (JD +
 * candidate profile become prompt context) -> generate (AI Service scores it) -> a
 * deterministic exception layer on top that never touches the LLM.
 *
 * Phase 6 adds the saga's trickiest piece (design doc: "document this explicitly"): a
 * job whose internal pool was too small doesn't just sit there. It's parked in
 * awaiting_enrichment and resumed one of three ways - see tryResumeAwaitingJobs() (a new
 * candidate might be exactly what was missing), EnrichmentTimeoutChecker (nothing
 * showed up in time, so rank with whatever's available - forward recovery, not rollback,
 * per design doc section 4's saga compensation rule), and handleEnrichmentDecision()
 * (HR/admin explicitly declines external sourcing - same forward-recovery path as the
 * timeout, just triggered early instead of waited out).
 *
 * The approval gate added after Phase 6: parking no longer auto-fires
 * enrichmentRequested. It fires enrichmentApprovalRequested instead - Notification
 * Service alerts HR/admin, and only their decision.made-style response
 * (EnrichmentDecisionMadeEvent, handled below) makes this call the real
 * enrichmentRequested that Enrichment Service acts on. The awaiting_enrichment row's
 * mere presence is still the single source of truth for "is this job still waiting" -
 * an approval decision that arrives after the row's already gone (resumed via a new
 * candidate, or an approval that arrives after a timeout already forced a decision) is
 * a no-op, same tolerance-of-staleness as DecisionMadeListener's null-match check.
 *
 * A second, later addition gives the same approval gate a second trigger:
 * awaiting_enrichment.blocking distinguishes the original case above (true - ranking
 * literally can't proceed, ExceptionRuleEngine never even ran) from a job that DID rank
 * but came back weak (blocking=false - no candidate cleared review clean, see
 * saveMatches). Blocking rows still gate ranking and still get the timeout/resume
 * machinery (EnrichmentTimeoutChecker, tryResumeAwaitingJobs). Advisory (non-blocking)
 * rows deliberately don't - the job already has a real shortlist and possibly HR
 * decisions recorded against it, so nothing here is allowed to silently re-rank and
 * wipe that out. HR approving from an advisory row only tops up the candidate pool for
 * a future manual look; declining just leaves the existing shortlist as-is.
 */
@Service
public class RankingService {

    private static final Logger log = LoggerFactory.getLogger(RankingService.class);

    private final CandidateVectorRepository vectorRepository;
    private final AiServiceClient aiServiceClient;
    private final JdTextFormatter jdTextFormatter;
    private final CandidateTextFormatter candidateTextFormatter;
    private final ExceptionRuleEngine exceptionRuleEngine;
    private final JobCandidateMatchRepository matchRepository;
    private final AwaitingEnrichmentRepository awaitingRepository;
    private final MatchingEventPublisher eventPublisher;
    private final FeedbackRescoreExecutor feedbackRescoreExecutor;
    private final CandidateServiceClient candidateServiceClient;

    public RankingService(
        CandidateVectorRepository vectorRepository,
        AiServiceClient aiServiceClient,
        JdTextFormatter jdTextFormatter,
        CandidateTextFormatter candidateTextFormatter,
        ExceptionRuleEngine exceptionRuleEngine,
        JobCandidateMatchRepository matchRepository,
        AwaitingEnrichmentRepository awaitingRepository,
        MatchingEventPublisher eventPublisher,
        FeedbackRescoreExecutor feedbackRescoreExecutor,
        CandidateServiceClient candidateServiceClient) {
        this.vectorRepository = vectorRepository;
        this.aiServiceClient = aiServiceClient;
        this.jdTextFormatter = jdTextFormatter;
        this.candidateTextFormatter = candidateTextFormatter;
        this.exceptionRuleEngine = exceptionRuleEngine;
        this.matchRepository = matchRepository;
        this.awaitingRepository = awaitingRepository;
        this.eventPublisher = eventPublisher;
        this.feedbackRescoreExecutor = feedbackRescoreExecutor;
        this.candidateServiceClient = candidateServiceClient;
    }

    /** Entry point from job.created. */
    public void rankJob(UUID jobId, Map<String, Object> jdStructured, int candidateThreshold) {
        List<CandidateSimilarity> candidates = topKFor(jdStructured, candidateThreshold);

        if (candidates.size() < candidateThreshold) {
            int deficit = candidateThreshold - candidates.size();
            parkAwaitingEnrichment(jobId, jdStructured, candidateThreshold, extractSkills(jdStructured), deficit);
            return;
        }

        performRanking(jobId, jdStructured, candidates, candidateThreshold);
    }

    /**
     * Called after CandidateCreatedListener stores a new candidate's vector - the new
     * arrival might be exactly what an awaiting job was short on. Re-embeds each
     * awaiting job's JD text, but that's an AI Service cache hit (Phase 1's embedding
     * cache, keyed by content hash) for every job whose JD hasn't changed, not a fresh
     * Ollama call - cheap even with several jobs waiting.
     */
    public void tryResumeAwaitingJobs() {
        for (AwaitingEnrichment awaiting : awaitingRepository.findByBlockingTrue()) {
            List<CandidateSimilarity> candidates = topKFor(awaiting.getStructuredJd(), awaiting.getCandidateThreshold());
            if (candidates.size() >= awaiting.getCandidateThreshold()) {
                log.info("job {} threshold now met ({} candidates) - resuming ranking", awaiting.getJobId(), candidates.size());
                awaitingRepository.delete(awaiting);
                performRanking(awaiting.getJobId(), awaiting.getStructuredJd(), candidates, awaiting.getCandidateThreshold());
            }
        }
    }

    /**
     * Timeout path (EnrichmentTimeoutChecker): forward recovery, not rollback (design
     * doc section 4) - rank with whatever's in the pool right now even if it's still
     * short of the original threshold, rather than leaving the job stuck forever.
     */
    public void resumeWithAvailable(AwaitingEnrichment awaiting) {
        List<CandidateSimilarity> candidates = topKFor(awaiting.getStructuredJd(), awaiting.getCandidateThreshold());
        log.warn("job {} enrichment timeout - proceeding with {} candidates (wanted {}), degraded shortlist",
            awaiting.getJobId(), candidates.size(), awaiting.getCandidateThreshold());
        awaitingRepository.delete(awaiting);
        if (!candidates.isEmpty()) {
            performRanking(awaiting.getJobId(), awaiting.getStructuredJd(), candidates, awaiting.getCandidateThreshold());
        } else {
            log.warn("job {} timed out with zero candidates available - nothing to rank", awaiting.getJobId());
        }
    }

    /**
     * Consumed from enrichment.decision.made. Three cases: a live blocking row (the
     * deficit gate), a live advisory row (weak shortlist, offered at ranking time), or
     * no row at all - which, for a job with a real but weak shortlist, means the offer
     * was only ever computed retroactively/on-demand (see weakQualityAdvisory) and
     * never actually persisted until now. A genuinely unrelated/stale decision (job
     * moved on via a new candidate, the timeout already fired, or HR already decided
     * this exact question before) is a no-op, not an error - these race independently
     * with no coordinator.
     */
    @Transactional
    public void handleEnrichmentDecision(UUID jobId, EnrichmentDecision decision) {
        AwaitingEnrichment existing = awaitingRepository.findById(jobId).orElse(null);

        if (existing != null && !existing.isBlocking() && existing.isResolved()) {
            log.warn("enrichment.decision.made={} for jobId={} but this weak-shortlist offer was already decided - ignoring",
                decision, jobId);
            return;
        }

        AwaitingEnrichment awaiting = existing != null ? existing : weakQualityAdvisory(jobId);
        if (awaiting == null) {
            log.warn("enrichment.decision.made={} for jobId={} but it's no longer awaiting enrichment - ignoring",
                decision, jobId);
            return;
        }
        AwaitingEnrichment resolvedAwaiting = awaiting;

        if (!awaiting.isBlocking()) {
            // Advisory row: the job already has a real shortlist (possibly with HR
            // decisions recorded against it), so this never ranks or touches matches -
            // it only decides whether to top up the candidate pool for a future look.
            // Kept as a resolved tombstone, not deleted, so a retroactive recompute
            // never re-offers a question HR already answered.
            resolvedAwaiting.markResolved();
            awaitingRepository.save(resolvedAwaiting);
            if (decision == EnrichmentDecision.APPROVED) {
                List<String> skills = extractSkills(resolvedAwaiting.getStructuredJd());
                int topUp = resolvedAwaiting.getCandidateThreshold();
                log.info("job {} weak shortlist - external sourcing approved, topping up the candidate pool", jobId);
                AfterCommit.run(() -> eventPublisher.publishEnrichmentRequested(jobId, skills, topUp));
            } else {
                log.info("job {} weak shortlist - external sourcing declined, keeping the existing shortlist", jobId);
            }
            return;
        }

        if (decision == EnrichmentDecision.APPROVED) {
            List<String> skills = extractSkills(resolvedAwaiting.getStructuredJd());
            int deficit = resolvedAwaiting.getCandidateThreshold()
                - topKFor(resolvedAwaiting.getStructuredJd(), resolvedAwaiting.getCandidateThreshold()).size();
            int clampedDeficit = Math.max(deficit, 0);
            log.info("job {} external sourcing approved - requesting enrichment", jobId);
            AfterCommit.run(() -> eventPublisher.publishEnrichmentRequested(jobId, skills, clampedDeficit));
        } else {
            log.info("job {} external sourcing declined - ranking with whatever's available now", jobId);
            resumeWithAvailable(resolvedAwaiting);
        }
    }

    /**
     * Applies to every job, not just ones ranked after this trigger shipped: a
     * persisted row (from maybeOfferExternalSourcing, at ranking time) is preferred,
     * but a job with no row at all - most commonly one ranked before this feature
     * existed - gets the same check run fresh against its current matches. Never
     * persisted or published from a pure read (GET must stay side-effect-free);
     * handleEnrichmentDecision persists it as a resolved tombstone the moment HR
     * actually acts on it.
     */
    @Transactional(readOnly = true)
    public AwaitingEnrichment getAwaitingEnrichment(UUID jobId) {
        AwaitingEnrichment row = awaitingRepository.findById(jobId).orElse(null);
        if (row != null) {
            return row.isResolved() ? null : row;
        }
        return weakQualityAdvisory(jobId);
    }

    private AwaitingEnrichment weakQualityAdvisory(UUID jobId) {
        List<JobCandidateMatch> matches = matchRepository.findByJobId(jobId);
        if (matches.isEmpty() || matches.stream().anyMatch(m -> m.getAiRecommendation() == AiRecommendation.PROCEED)) {
            return null;
        }
        return new AwaitingEnrichment(jobId, matches.get(0).getStructuredJd(), matches.size(), false);
    }

    @Transactional(readOnly = true)
    public Page<JobCandidateMatch> getMatches(UUID jobId, Pageable pageable) {
        return matchRepository.findByJobIdOrderByScoreDesc(jobId, pageable);
    }

    @Transactional(readOnly = true)
    public Page<JobCandidateMatch> getExceptions(UUID jobId, Pageable pageable) {
        return matchRepository.findByJobIdAndExceptionReasonIsNotNullOrderByScoreDesc(jobId, pageable);
    }

    @Transactional(readOnly = true)
    public JobCandidateMatch getMatch(UUID matchId) {
        return matchRepository.findById(matchId)
            .orElseThrow(() -> new NotFoundException("Match not found: " + matchId));
    }

    /**
     * Consumed from decision.made (Phase 7's feedback loop). A REJECTED decision is the
     * only trigger for re-scoring - APPROVED/INFO_REQUESTED just record the status,
     * since there's no new negative signal worth propagating to other candidates.
     *
     * The re-score itself happens after this transaction commits, via a separate async
     * bean (FeedbackRescoreExecutor) - not inline here. Two reasons, both found by
     * actually running this against 78 pending candidates: it makes slow external AI
     * calls that shouldn't block the Kafka listener thread that triggered this for
     * potentially minutes (risking a consumer-group rebalance), and on this machine a
     * synchronous version of this loop crashed the JVM under memory pressure before
     * processing a single candidate. See FeedbackRescoreExecutor's class comment.
     */
    @Transactional
    public void recordDecisionAndMaybeRescore(UUID matchId, Decision decision) {
        JobCandidateMatch match = matchRepository.findById(matchId).orElse(null);
        if (match == null) {
            log.warn("decision.made for unknown matchId={}", matchId);
            return;
        }
        match.recordDecision(decision);
        matchRepository.save(match);

        if (decision == Decision.REJECTED) {
            UUID jobId = match.getJobId();
            String reasoning = match.getReasoning();
            AfterCommit.run(() -> feedbackRescoreExecutor.rescorePendingAfterRejection(jobId, reasoning));
        }
    }

    private List<CandidateSimilarity> topKFor(Map<String, Object> jdStructured, int k) {
        String jdText = jdTextFormatter.toEmbeddableText(jdStructured);
        float[] jdEmbedding = aiServiceClient.embed(jdText);
        return vectorRepository.topK(jdEmbedding, k);
    }

    @Transactional
    void parkAwaitingEnrichment(
        UUID jobId, Map<String, Object> jdStructured, int candidateThreshold, List<String> skills, int deficit) {
        awaitingRepository.save(new AwaitingEnrichment(jobId, jdStructured, candidateThreshold, true));
        log.info("job {} internal pool insufficient: threshold={} deficit={} - parked awaiting HR/admin approval for external sourcing",
            jobId, candidateThreshold, deficit);
        AfterCommit.run(() -> eventPublisher.publishEnrichmentApprovalRequested(jobId, skills, deficit));
    }

    /** Each RAG call is a slow external HTTP round-trip - done outside any DB transaction, before the (fast) DB write phase. */
    private void performRanking(
        UUID jobId, Map<String, Object> jdStructured, List<CandidateSimilarity> candidates, int candidateThreshold) {
        String jdText = jdTextFormatter.toEmbeddableText(jdStructured);
        List<ScoredCandidate> scored = new ArrayList<>();
        for (CandidateSimilarity candidate : candidates) {
            String candidateText = candidateTextFormatter.toEmbeddableText(candidate.structured());
            Map<String, Object> aiResult = aiServiceClient.scoreCandidate(
                RagScoringPrompt.build(jdText, candidateText), candidate.similarity());
            scored.add(new ScoredCandidate(
                candidate.candidateId(),
                candidate.structured(),
                extractScore(aiResult, candidate.candidateId()),
                extractReasoning(aiResult),
                extractConcerns(aiResult)
            ));
        }

        double mean = scored.stream().mapToInt(ScoredCandidate::score).average().orElse(0);
        double stdDev = standardDeviation(scored, mean);

        saveMatches(jobId, jdStructured, scored, mean, stdDev, candidateThreshold);
        log.info("job {} ranking complete: candidates={}", jobId, scored.size());
    }

    @Transactional
    void saveMatches(
        UUID jobId, Map<String, Object> jdStructured, List<ScoredCandidate> scored, double mean, double stdDev,
        int candidateThreshold) {
        // Reprocessing the same job.created (e.g. a consumer-group replay, same as
        // observed live with candidate.created in Phase 3) should overwrite the
        // SUGGESTED shortlist, not duplicate it - and never wipe real applicants
        // who entered the pipeline via the careers portal in the meantime.
        java.util.Set<UUID> appliedCandidateIds = matchRepository
            .findByJobIdAndMatchOrigin(jobId, MatchOrigin.APPLIED).stream()
            .map(JobCandidateMatch::getCandidateId)
            .collect(java.util.stream.Collectors.toSet());
        matchRepository.deleteByJobIdAndMatchOrigin(jobId, MatchOrigin.SUGGESTED);

        boolean anyCleanMatch = false;
        for (ScoredCandidate s : scored) {
            if (appliedCandidateIds.contains(s.candidateId())) {
                continue; // already an applicant; their APPLIED row stands
            }
            List<String> reasons = exceptionRuleEngine.evaluate(
                jdStructured, s.structured(), s.score(), mean, stdDev, scored.size());
            AiRecommendation recommendation = exceptionRuleEngine.recommend(reasons);
            String exceptionReason = reasons.isEmpty() ? null : String.join(",", reasons);
            anyCleanMatch = anyCleanMatch || recommendation == AiRecommendation.PROCEED;

            matchRepository.save(new JobCandidateMatch(
                jobId, s.candidateId(), s.score(), s.reasoning(), s.concerns(), exceptionReason, recommendation, jdStructured));
        }

        maybeOfferExternalSourcing(jobId, jdStructured, candidateThreshold, anyCleanMatch, scored.size());
        AfterCommit.run(() -> eventPublisher.publishMatchingCompleted(jobId));
        // Strong suggested matches who are registered get invited to apply.
        // After commit (matches durable first); candidate-service re-checks
        // registered/opt-in/dedupe/rate-limit/already-applied authoritatively.
        List<ScoredCandidate> invitees = scored.stream()
            .filter(s -> s.score() >= 70 && !appliedCandidateIds.contains(s.candidateId()))
            .toList();
        if (!invitees.isEmpty()) {
            AfterCommit.run(() -> inviteHighScorers(jobId, jdStructured, invitees));
        }
    }

    private void inviteHighScorers(UUID jobId, Map<String, Object> jdStructured,
            List<ScoredCandidate> invitees) {
        try {
            Map<UUID, CandidateSummary> summaries = new java.util.HashMap<>();
            for (CandidateSummary summary : candidateServiceClient.listAll()) {
                if (summary.id() != null) {
                    summaries.put(summary.id(), summary);
                }
            }
            String jobTitle = textOrNull(jdStructured.get("title"));
            String company = textOrNull(jdStructured.get("company"));
            if (company == null) {
                company = textOrNull(jdStructured.get("company_name"));
            }
            for (ScoredCandidate s : invitees) {
                CandidateSummary summary = summaries.get(s.candidateId());
                if (summary == null || summary.email() == null || summary.email().isBlank()) {
                    continue;
                }
                if (!isRegistered(summary)) {
                    continue; // sourced/unregistered: never invited (no consent)
                }
                candidateServiceClient.createInvitation(jobId, s.candidateId(), summary.email(),
                    s.score(), s.reasoning(), jobTitle, company);
            }
        } catch (Exception e) {
            log.warn("inviting high scorers for job {} failed: {}", jobId, e.toString());
        }
    }

    /** Mirrors candidate-service's rule; that service remains the authority. */
    private boolean isRegistered(CandidateSummary summary) {
        if ("APPLICATION".equalsIgnoreCase(summary.source() != null ? summary.source() : "")) {
            return true;
        }
        Map<String, Object> s = summary.structured();
        if (s == null) {
            return false;
        }
        for (String key : List.of("userId", "user_id", "portalUserId", "portal_user_id")) {
            Object value = s.get(key);
            if (value != null && !value.toString().isBlank()) {
                return true;
            }
        }
        Object portal = s.get("portal");
        return Boolean.TRUE.equals(portal) || "true".equalsIgnoreCase(String.valueOf(portal));
    }

    private String textOrNull(Object value) {
        return value != null && !value.toString().isBlank() ? value.toString().trim() : null;
    }

    /**
     * The approval gate's second trigger (see class comment): the internal pool met the
     * threshold, ranking actually ran, but nothing cleared review clean (no PROCEED
     * recommendation) - every candidate is flagged, overqualified, a skill gap, or an
     * outlier. That's worth surfacing to HR the same way an outright deficit is, just
     * advisory (blocking=false) since there's already a real shortlist to fall back on.
     * In practice saveMatches only runs once per job (nothing currently re-ranks a
     * READY job), so this mostly matters once - but a stale, still-open advisory row
     * from an earlier round (e.g. a job.created replay) is replaced, not duplicated;
     * a row HR already resolved is left untouched so a replay can't re-ask a decided
     * question.
     */
    private void maybeOfferExternalSourcing(
        UUID jobId, Map<String, Object> jdStructured, int candidateThreshold, boolean anyCleanMatch, int scoredCount) {
        AwaitingEnrichment existingAdvisory = awaitingRepository.findById(jobId).filter(a -> !a.isBlocking()).orElse(null);
        if (existingAdvisory != null && existingAdvisory.isResolved()) {
            return;
        }
        if (existingAdvisory != null) {
            awaitingRepository.delete(existingAdvisory);
        }

        if (scoredCount == 0 || anyCleanMatch) {
            return;
        }

        awaitingRepository.save(new AwaitingEnrichment(jobId, jdStructured, candidateThreshold, false));
        log.info("job {} ranked but no candidate cleared review clean - offering external sourcing (advisory)", jobId);
        List<String> skills = extractSkills(jdStructured);
        AfterCommit.run(() -> eventPublisher.publishEnrichmentApprovalRequested(jobId, skills, candidateThreshold));
    }

    private double standardDeviation(List<ScoredCandidate> scored, double mean) {
        double variance = scored.stream()
            .mapToDouble(s -> Math.pow(s.score() - mean, 2))
            .average()
            .orElse(0);
        return Math.sqrt(variance);
    }

    @SuppressWarnings("unchecked")
    private List<String> extractSkills(Map<String, Object> jdStructured) {
        Object skills = jdStructured.get("skills");
        if (skills instanceof List<?> list) {
            return list.stream().map(String::valueOf).toList();
        }
        return List.of();
    }

    private int extractScore(Map<String, Object> aiResult, UUID candidateId) {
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
