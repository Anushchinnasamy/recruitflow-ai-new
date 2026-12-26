package com.recruitflow.workflow;

import com.recruitflow.common.events.Decision;
import com.recruitflow.common.events.EnrichmentDecision;
import com.recruitflow.common.transaction.AfterCommit;
import com.recruitflow.workflow.client.CandidateServiceClient;
import com.recruitflow.workflow.client.MatchSummary;
import com.recruitflow.workflow.client.MatchingServiceClient;
import com.recruitflow.workflow.event.DecisionEventPublisher;
import com.recruitflow.workflow.event.EnrichmentDecisionEventPublisher;
import com.recruitflow.workflow.web.DecisionRequest;
import com.recruitflow.workflow.web.DecisionResponse;
import com.recruitflow.workflow.web.EnrichmentApprovalResponse;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkflowService {

    private static final Logger log = LoggerFactory.getLogger(WorkflowService.class);

    private final MatchDecisionRepository decisionRepository;
    private final AuditLogRepository auditLogRepository;
    private final MatchingServiceClient matchingServiceClient;
    private final CandidateServiceClient candidateServiceClient;
    private final DecisionEventPublisher eventPublisher;
    private final EnrichmentApprovalRepository enrichmentApprovalRepository;
    private final EnrichmentDecisionEventPublisher enrichmentEventPublisher;

    public WorkflowService(
        MatchDecisionRepository decisionRepository,
        AuditLogRepository auditLogRepository,
        MatchingServiceClient matchingServiceClient,
        CandidateServiceClient candidateServiceClient,
        DecisionEventPublisher eventPublisher,
        EnrichmentApprovalRepository enrichmentApprovalRepository,
        EnrichmentDecisionEventPublisher enrichmentEventPublisher) {
        this.decisionRepository = decisionRepository;
        this.auditLogRepository = auditLogRepository;
        this.matchingServiceClient = matchingServiceClient;
        this.candidateServiceClient = candidateServiceClient;
        this.eventPublisher = eventPublisher;
        this.enrichmentApprovalRepository = enrichmentApprovalRepository;
        this.enrichmentEventPublisher = enrichmentEventPublisher;
    }

    @Transactional
    public DecisionResponse decide(UUID matchId, Decision decision, DecisionRequest request) {
        if (decision == Decision.INFO_REQUESTED && (request.hrNotes() == null || request.hrNotes().isBlank())) {
            throw new IllegalArgumentException("hrNotes is required when requesting more information");
        }

        // Sync call, per design doc section 3: Workflow doesn't own match data, and
        // needs jobId/candidateId now to record a meaningful decision + audit entry.
        MatchSummary match = matchingServiceClient.getMatch(matchId);

        // Phase 7a: the actor is the authenticated principal (the JWT's subject),
        // never client input - a client-supplied "who am I" string would defeat the
        // point of adding real authentication in the first place.
        String actor = SecurityContextHolder.getContext().getAuthentication().getName();

        // A second decide() on the same matchId hits the DB's unique constraint on
        // match_id and surfaces as a 409 via common's GlobalExceptionHandler, same
        // pattern as Candidate Service's (source, external_ref) dedup conflict.
        MatchDecision saved = decisionRepository.save(
            new MatchDecision(matchId, match.jobId(), match.candidateId(), decision, request.hrNotes(), actor));

        String details = "%s candidate for job %s%s".formatted(
            decision, match.jobId(), request.hrNotes() != null ? " - " + request.hrNotes() : "");
        auditLogRepository.save(new AuditLog(match.jobId(), matchId, decision.name(), actor, details));

        AfterCommit.run(() -> eventPublisher.publish(matchId, decision, request.hrNotes()));
        if (decision == Decision.INFO_REQUESTED) {
            // Mirror request-info into the application's message thread so the
            // candidate can reply there (no-op for sourced candidates with no
            // portal application; candidate email/in-app notice already flows
            // from decision.made, so this creates the message only).
            String hrNotes = request.hrNotes();
            AfterCommit.run(() -> candidateServiceClient.requestInfoMessage(
                match.jobId(), match.candidateId(), hrNotes, actor));
        }
        log.info("decision recorded matchId={} decision={} actor={}", matchId, decision, actor);

        return DecisionResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public Page<AuditLog> getAudit(UUID jobId, Pageable pageable) {
        return auditLogRepository.findByJobIdOrderByCreatedAtDesc(jobId, pageable);
    }

    /**
     * The approval gate's HR-facing half. No sync call to Matching Service first (unlike
     * decide() above) - matching-service tolerates a decision for a job that's no
     * longer awaiting enrichment as a no-op (see RankingService.handleEnrichmentDecision),
     * the same eventual-consistency trust every other choreographed flow in this system
     * already relies on, so adding a validating round-trip here wasn't worth the new
     * coupling.
     */
    @Transactional
    public EnrichmentApprovalResponse decideEnrichment(UUID jobId, EnrichmentDecision decision) {
        String actor = SecurityContextHolder.getContext().getAuthentication().getName();

        EnrichmentApproval saved = enrichmentApprovalRepository.save(new EnrichmentApproval(jobId, decision, actor));

        String details = "External sourcing %s for job %s".formatted(decision, jobId);
        auditLogRepository.save(new AuditLog(jobId, null, "ENRICHMENT_" + decision, actor, details));

        AfterCommit.run(() -> enrichmentEventPublisher.publish(jobId, decision, actor));
        log.info("enrichment decision recorded jobId={} decision={} actor={}", jobId, decision, actor);

        return EnrichmentApprovalResponse.from(saved);
    }
}
