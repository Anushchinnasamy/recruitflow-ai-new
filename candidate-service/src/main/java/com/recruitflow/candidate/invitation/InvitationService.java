package com.recruitflow.candidate.invitation;

import com.recruitflow.candidate.Candidate;
import com.recruitflow.candidate.CandidateRepository;
import com.recruitflow.candidate.CandidateSource;
import com.recruitflow.candidate.application.JobApplicationRepository;
import com.recruitflow.candidate.client.PortalClients;
import com.recruitflow.candidate.invitation.InvitationDtos.CreateInvitationRequest;
import com.recruitflow.candidate.invitation.InvitationDtos.CreateInvitationResult;
import com.recruitflow.candidate.invitation.InvitationDtos.HrJobInvitationsResponse;
import com.recruitflow.candidate.invitation.InvitationDtos.InvitationResponse;
import com.recruitflow.candidate.invitation.InvitationDtos.InvitationStats;
import com.recruitflow.candidate.portal.PortalIdentity;
import com.recruitflow.common.exception.NotFoundException;
import com.recruitflow.common.transaction.AfterCommit;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Job invitations for strong suggested matches. Creation is internal
 * (matching-service, after ranking) and guarded: registered candidates only,
 * job-alert opt-in respected, never for someone who already applied, deduped
 * per (job, candidate), at most 3 invitations per candidate per 7 days.
 * Notification (in-app + email) goes through notification-service's internal
 * API, best-effort after commit - the invitation row is the durable record.
 */
@Service
public class InvitationService {

    private static final Logger log = LoggerFactory.getLogger(InvitationService.class);
    static final int MIN_SCORE = 70;
    static final int MAX_PER_7_DAYS = 3;

    private final JobInvitationRepository invitationRepository;
    private final CandidateRepository candidateRepository;
    private final JobApplicationRepository applicationRepository;
    private final PortalClients clients;

    public InvitationService(JobInvitationRepository invitationRepository,
            CandidateRepository candidateRepository,
            JobApplicationRepository applicationRepository,
            PortalClients clients) {
        this.invitationRepository = invitationRepository;
        this.candidateRepository = candidateRepository;
        this.applicationRepository = applicationRepository;
        this.clients = clients;
    }

    // ---------- internal create (matching-service) ----------

    @Transactional
    public CreateInvitationResult createInternal(CreateInvitationRequest request) {
        if (request == null || request.jobId() == null || request.candidateId() == null) {
            throw new IllegalArgumentException("jobId and candidateId are required");
        }
        int score = request.score() != null ? request.score() : 0;
        if (score < MIN_SCORE) {
            return skipped("LOW_SCORE", null);
        }
        Candidate candidate = candidateRepository.findById(request.candidateId()).orElse(null);
        if (candidate == null) {
            return skipped("CANDIDATE_NOT_FOUND", null);
        }
        if (!isRegistered(candidate)) {
            return skipped("NOT_REGISTERED", null);
        }
        if (!jobAlertsOptIn(candidate)) {
            return skipped("OPTED_OUT", null);
        }
        String email = candidate.getEmail();
        if (applicationRepository.existsByCandidateEmailAndJobId(email, request.jobId())
                || applicationRepository.findByCandidateIdAndJobId(candidate.getId(), request.jobId()).isPresent()) {
            return skipped("ALREADY_APPLIED", null);
        }
        var existing = invitationRepository.findByJobIdAndCandidateId(request.jobId(), candidate.getId());
        if (existing.isPresent()) {
            JobInvitation invitation = existing.get();
            refreshExpiry(List.of(invitation));
            return skipped("DUPLICATE", invitation);
        }
        long recent = invitationRepository.countByCandidateIdAndCreatedAtAfter(
            candidate.getId(), Instant.now().minus(7, ChronoUnit.DAYS));
        if (recent >= MAX_PER_7_DAYS) {
            return skipped("RATE_LIMITED", null);
        }

        JobInvitation invitation = new JobInvitation(
            request.jobId(), candidate.getId(), email,
            blankToNull(request.jobTitle()), blankToNull(request.company()),
            Math.min(100, score), request.reasoning());
        invitationRepository.save(invitation);
        log.info("job invitation created id={} jobId={} candidateId={} score={}",
            invitation.getId(), invitation.getJobId(), invitation.getCandidateId(), score);

        String candidateName = candidate.getName();
        AfterCommit.run(() -> clients.notifyJobInvitation(
            invitation.getId(), invitation.getJobId(), invitation.getJobTitle(),
            invitation.getCompany(), candidateName, email, invitation.getScore(),
            invitation.getReasoning(), invitation.getExpiresAt()));
        return new CreateInvitationResult(true, "CREATED", InvitationResponse.from(invitation));
    }

    // ---------- candidate-facing ----------

    @Transactional
    public List<InvitationResponse> myInvitations(PortalIdentity identity) {
        Map<UUID, JobInvitation> byId = new LinkedHashMap<>();
        invitationRepository.findByCandidateEmailIgnoreCaseOrderByCreatedAtDesc(identity.email())
            .forEach(i -> byId.put(i.getId(), i));
        candidateRepository.findBySourceAndExternalRef(CandidateSource.APPLICATION, identity.email())
            .ifPresent(candidate -> invitationRepository
                .findByCandidateIdOrderByCreatedAtDesc(candidate.getId())
                .forEach(i -> byId.putIfAbsent(i.getId(), i)));
        List<JobInvitation> invitations = new ArrayList<>(byId.values());
        refreshExpiry(invitations);
        invitations.sort((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));
        return invitations.stream().map(InvitationResponse::from).toList();
    }

    @Transactional
    public InvitationResponse markViewed(PortalIdentity identity, UUID invitationId) {
        JobInvitation invitation = ownInvitation(identity, invitationId);
        refreshExpiry(List.of(invitation));
        invitation.markViewed(); // no-op unless INVITED; idempotent
        return InvitationResponse.from(invitationRepository.save(invitation));
    }

    @Transactional
    public InvitationResponse decline(PortalIdentity identity, UUID invitationId) {
        JobInvitation invitation = ownInvitation(identity, invitationId);
        refreshExpiry(List.of(invitation));
        switch (invitation.getStatus()) {
            case INVITED, VIEWED -> invitation.markDeclined();
            case DECLINED -> {
                // idempotent
            }
            case APPLIED, EXPIRED -> throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Invitation in status " + invitation.getStatus() + " cannot be declined");
        }
        return InvitationResponse.from(invitationRepository.save(invitation));
    }

    /**
     * Apply-flow hook: an invitation for this (job, candidate) converts to
     * APPLIED. Runs even if the invitation just passed its expiry - the
     * application is the truth HR conversion stats should reflect.
     */
    @Transactional
    public void markApplied(UUID jobId, UUID candidateId, String candidateEmail) {
        invitationRepository.findByJobIdAndCandidateId(jobId, candidateId)
            .filter(i -> i.getStatus() == InvitationStatus.INVITED
                || i.getStatus() == InvitationStatus.VIEWED
                || i.getStatus() == InvitationStatus.EXPIRED)
            .ifPresent(i -> {
                i.markApplied();
                invitationRepository.save(i);
                log.info("job invitation {} converted to APPLIED jobId={} candidateId={}",
                    i.getId(), jobId, candidateId);
            });
    }

    // ---------- HR-facing ----------

    @Transactional
    public HrJobInvitationsResponse hrJobInvitations(UUID jobId) {
        List<JobInvitation> invitations = invitationRepository.findByJobIdOrderByCreatedAtDesc(jobId);
        refreshExpiry(invitations);
        return new HrJobInvitationsResponse(jobId,
            invitations.stream().map(InvitationResponse::from).toList(),
            stats(jobId, invitations));
    }

    @Transactional
    public InvitationStats hrJobInvitationStats(UUID jobId) {
        List<JobInvitation> invitations = invitationRepository.findByJobIdOrderByCreatedAtDesc(jobId);
        refreshExpiry(invitations);
        return stats(jobId, invitations);
    }

    // ---------- helpers ----------

    private InvitationStats stats(UUID jobId, List<JobInvitation> invitations) {
        long total = invitations.size();
        long invited = count(invitations, InvitationStatus.INVITED);
        long viewed = count(invitations, InvitationStatus.VIEWED);
        long applied = count(invitations, InvitationStatus.APPLIED);
        long declined = count(invitations, InvitationStatus.DECLINED);
        long expired = count(invitations, InvitationStatus.EXPIRED);
        // "Viewed" for rates = everyone who got past INVITED (viewed, applied or declined).
        long seen = viewed + applied + declined;
        return new InvitationStats(jobId, total, invited, viewed, applied, declined, expired,
            total == 0 ? 0 : round4((double) seen / total),
            total == 0 ? 0 : round4((double) applied / total));
    }

    private long count(List<JobInvitation> invitations, InvitationStatus status) {
        return invitations.stream().filter(i -> i.getStatus() == status).count();
    }

    private double round4(double value) {
        return Math.round(value * 10000.0) / 10000.0;
    }

    private JobInvitation ownInvitation(PortalIdentity identity, UUID invitationId) {
        JobInvitation invitation = invitationRepository.findById(invitationId)
            .orElseThrow(() -> new NotFoundException("Invitation not found: " + invitationId));
        boolean own = invitation.getCandidateEmail().equalsIgnoreCase(identity.email())
            || candidateRepository
                .findBySourceAndExternalRef(CandidateSource.APPLICATION, identity.email())
                .map(c -> c.getId().equals(invitation.getCandidateId()))
                .orElse(false);
        if (!own) {
            throw new NotFoundException("Invitation not found: " + invitationId);
        }
        return invitation;
    }

    private void refreshExpiry(List<JobInvitation> invitations) {
        Instant now = Instant.now();
        invitations.forEach(i -> {
            if (i.refreshExpiry(now)) {
                invitationRepository.save(i);
            }
        });
    }

    private CreateInvitationResult skipped(String reason, JobInvitation existing) {
        return new CreateInvitationResult(false, reason,
            existing != null ? InvitationResponse.from(existing) : null);
    }

    /**
     * Registered = self-registered portal candidate (source APPLICATION), or a
     * sourced record linked to a portal account in structured
     * (userId/user_id/portalUserId/portal_user_id, or portal=true).
     * GITHUB/EXTERNAL_MOCK/INTERNAL records without that link never opted in.
     */
    static boolean isRegistered(Candidate candidate) {
        if (candidate.getSource() == CandidateSource.APPLICATION) {
            return true;
        }
        Map<String, Object> s = candidate.getStructured();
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

    /** structured jobAlertsOptIn (or job_alerts_opt_in); absent = opted in (default true). */
    static boolean jobAlertsOptIn(Candidate candidate) {
        Map<String, Object> s = candidate.getStructured();
        if (s == null) {
            return true;
        }
        Object value = s.containsKey("jobAlertsOptIn") ? s.get("jobAlertsOptIn") : s.get("job_alerts_opt_in");
        if (value == null) {
            return true;
        }
        if (value instanceof Boolean b) {
            return b;
        }
        return !"false".equalsIgnoreCase(value.toString().trim());
    }

    private String blankToNull(String value) {
        return value != null && !value.isBlank() ? value.trim() : null;
    }
}
