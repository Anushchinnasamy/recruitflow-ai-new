package com.recruitflow.notification;

import com.recruitflow.common.events.Decision;
import com.recruitflow.notification.client.CandidateServiceClient;
import com.recruitflow.notification.client.CandidateSummary;
import com.recruitflow.notification.client.HrUserSummary;
import com.recruitflow.notification.client.JobServiceClient;
import com.recruitflow.notification.client.JobSummary;
import com.recruitflow.notification.client.MatchSummary;
import com.recruitflow.notification.client.MatchingServiceClient;
import com.recruitflow.notification.client.WorkflowServiceClient;
import com.recruitflow.notification.email.EmailDispatcher;
import com.recruitflow.notification.email.EmailRequest;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Resolves foreign IDs via sync REST calls (design doc section 3's "query = sync"
 * rule, same as CandidateCreatedListener's embedding call in Matching Service) then
 * hands the actual send off to EmailDispatcher's @Async methods - this class itself
 * stays fast on the Kafka listener thread; only the SMTP round-trip + retry loop is
 * pushed off it.
 */
@Component
public class NotificationOrchestrator {

    private static final Logger log = LoggerFactory.getLogger(NotificationOrchestrator.class);

    private final JobServiceClient jobServiceClient;
    private final CandidateServiceClient candidateServiceClient;
    private final MatchingServiceClient matchingServiceClient;
    private final WorkflowServiceClient workflowServiceClient;
    private final EmailDispatcher emailDispatcher;

    public NotificationOrchestrator(
        JobServiceClient jobServiceClient,
        CandidateServiceClient candidateServiceClient,
        MatchingServiceClient matchingServiceClient,
        WorkflowServiceClient workflowServiceClient,
        EmailDispatcher emailDispatcher) {
        this.jobServiceClient = jobServiceClient;
        this.candidateServiceClient = candidateServiceClient;
        this.matchingServiceClient = matchingServiceClient;
        this.workflowServiceClient = workflowServiceClient;
        this.emailDispatcher = emailDispatcher;
    }

    /** matching.completed: tell every HR/ADMIN user the shortlist for this job is ready. */
    public void onMatchingCompleted(UUID jobId) {
        JobSummary job = jobServiceClient.getJob(jobId);
        List<HrUserSummary> hrUsers = workflowServiceClient.listUsers();
        if (hrUsers.isEmpty()) {
            log.warn("matching.completed jobId={} but no HR/ADMIN users are registered - nothing to notify", jobId);
            return;
        }

        for (HrUserSummary user : hrUsers) {
            Map<String, Object> model = Map.of(
                "recipientName", user.name(),
                "jobTitle", job.title(),
                "jobId", jobId.toString());
            // HR/ADMIN are real, registered system users (Phase 7a auth) - the
            // internal-vs-external consent question (addendum 3.2) only applies to
            // candidates, never to them.
            emailDispatcher.sendReal(new EmailRequest(
                user.email(), NotificationType.HR_SHORTLIST_READY, jobId, null,
                "Shortlist ready for " + job.title(), "hr-shortlist-ready", model));
        }
    }

    /**
     * enrichment.approval.requested: tell every HR/ADMIN user a job needs a sourcing
     * decision before Enrichment Service is allowed to call out to GitHub. Fires for
     * two different reasons upstream (an outright deficit, or a healthy-sized but weak
     * shortlist) that this can't distinguish from the event alone - the template copy
     * is deliberately worded to be true either way rather than asserting a cause.
     */
    public void onEnrichmentApprovalRequested(UUID jobId, List<String> skills, int deficit) {
        JobSummary job = jobServiceClient.getJob(jobId);
        List<HrUserSummary> hrUsers = workflowServiceClient.listUsers();
        if (hrUsers.isEmpty()) {
            log.warn("enrichment.approval.requested jobId={} but no HR/ADMIN users are registered - nothing to notify", jobId);
            return;
        }

        String skillList = String.join(", ", skills);
        for (HrUserSummary user : hrUsers) {
            Map<String, Object> model = Map.of(
                "recipientName", user.name(),
                "jobTitle", job.title(),
                "jobId", jobId.toString(),
                "skills", skillList,
                "deficit", deficit);
            emailDispatcher.sendReal(new EmailRequest(
                user.email(), NotificationType.ENRICHMENT_APPROVAL_REQUESTED, jobId, null,
                "Approval needed: external sourcing for " + job.title(), "enrichment-approval-requested", model));
        }
    }

    /** decision.made: email the candidate, branching by decision type and the source-based consent rule. */
    public void onDecisionMade(UUID matchId, Decision decision, String hrNotes) {
        MatchSummary match = matchingServiceClient.getMatch(matchId);
        CandidateSummary candidate = candidateServiceClient.getCandidate(match.candidateId());
        JobSummary job = jobServiceClient.getJob(match.jobId());

        switch (decision) {
            case APPROVED -> sendToCandidate(
                NotificationType.SHORTLISTED, matchId, match.jobId(), candidate,
                "You've been shortlisted for " + job.title(), "shortlisted",
                Map.of("candidateName", candidate.name(), "jobTitle", job.title()));

            case REJECTED -> {
                if (!job.sendRejectionEmails()) {
                    log.info("rejection email skipped (toggle off) matchId={} jobId={}", matchId, match.jobId());
                    return;
                }
                sendToCandidate(
                    NotificationType.REJECTED, matchId, match.jobId(), candidate,
                    "Update on your application for " + job.title(), "rejected",
                    Map.of("candidateName", candidate.name(), "jobTitle", job.title()));
            }

            case INFO_REQUESTED -> sendToCandidate(
                NotificationType.INFO_REQUESTED, matchId, match.jobId(), candidate,
                "We'd like more information regarding " + job.title(), "info-requested",
                Map.of("candidateName", candidate.name(), "jobTitle", job.title(), "hrNotes", hrNotes));
        }
    }

    /** Internal call from candidate-service: a portal candidate applied - tell HR/ADMIN. */
    public void onApplicationReceived(UUID jobId, String jobTitle, String candidateName,
            String candidateEmail, Integer matchScore) {
        List<HrUserSummary> hrUsers = workflowServiceClient.listUsers();
        if (hrUsers.isEmpty()) {
            log.warn("application received jobId={} but no HR/ADMIN users are registered", jobId);
            return;
        }
        for (HrUserSummary user : hrUsers) {
            Map<String, Object> model = Map.of(
                "recipientName", user.name(),
                "jobTitle", jobTitle != null ? jobTitle : "",
                "jobId", jobId.toString(),
                "candidateName", candidateName != null ? candidateName : "",
                "candidateEmail", candidateEmail != null ? candidateEmail : "",
                "matchScore", matchScore != null ? matchScore : 0);
            emailDispatcher.sendReal(new EmailRequest(
                user.email(), NotificationType.HR_APPLICATION_RECEIVED, jobId, null,
                "New application for " + jobTitle, "hr-application-received", model));
        }
    }

    /**
     * Internal call from candidate-service: a message was posted in an
     * application thread. HR/ADMIN sender -> notify the candidate (they
     * applied, so this is a real send / log-only per mail mode);
     * CANDIDATE sender -> notify every HR/ADMIN user. The Notification row
     * doubles as the in-app inbox entry (GET /notifications/mine).
     */
    public void onApplicationMessage(UUID applicationId, UUID jobId, String jobTitle,
            String candidateName, String candidateEmail, String senderRole,
            String senderEmail, String senderName, String kind, String body) {
        boolean infoRequest = "INFO_REQUEST".equalsIgnoreCase(kind != null ? kind : "");
        String preview = body != null && body.length() > 300 ? body.substring(0, 300) + "..." : body;
        if ("CANDIDATE".equalsIgnoreCase(senderRole != null ? senderRole : "")) {
            List<HrUserSummary> hrUsers = workflowServiceClient.listUsers();
            if (hrUsers.isEmpty()) {
                log.warn("candidate message applicationId={} but no HR/ADMIN users registered",
                    applicationId);
                return;
            }
            for (HrUserSummary user : hrUsers) {
                Map<String, Object> model = Map.of(
                    "recipientName", user.name(),
                    "jobTitle", jobTitle != null ? jobTitle : "",
                    "candidateName", candidateName != null ? candidateName : "",
                    "candidateEmail", candidateEmail != null ? candidateEmail : "",
                    "messageBody", body != null ? body : "");
                emailDispatcher.sendReal(new EmailRequest(
                    user.email(), NotificationType.HR_APPLICATION_MESSAGE, jobId, null,
                    "New message from " + candidateName + " for " + jobTitle,
                    "hr-application-message", model, applicationId,
                    "New candidate message",
                    candidateName + " replied on " + jobTitle + ": " + preview));
            }
            return;
        }
        String sender = senderName != null && !senderName.isBlank() ? senderName : "the hiring team";
        Map<String, Object> model = Map.of(
            "candidateName", candidateName != null ? candidateName : "",
            "jobTitle", jobTitle != null ? jobTitle : "",
            "senderName", sender,
            "infoRequest", infoRequest,
            "messageBody", body != null ? body : "");
        emailDispatcher.sendReal(new EmailRequest(
            candidateEmail,
            infoRequest ? NotificationType.INFO_REQUESTED : NotificationType.APPLICATION_MESSAGE,
            jobId, null,
            infoRequest ? "We'd like more information regarding " + jobTitle
                : "New message about your application for " + jobTitle,
            "application-message", model, applicationId,
            infoRequest ? "More information requested" : "New message from HR",
            sender + " on " + jobTitle + ": " + preview));
    }

    /**
     * Internal call from candidate-service: a registered candidate scored
     * >= 70 in ranking and was invited to apply. They opted in to job alerts
     * (checked in candidate-service), so this is a real send / log-only per
     * mail mode. The Notification row is the in-app inbox entry
     * (GET /notifications/mine, relatedJobId set for deep-linking).
     */
    public void onJobInvitation(UUID invitationId, UUID jobId, String jobTitle,
            String company, String candidateName, String candidateEmail,
            Integer score, String reasoning, String expiresAt) {
        String title = jobTitle != null && !jobTitle.isBlank() ? jobTitle : "a new role";
        Map<String, Object> model = Map.of(
            "candidateName", candidateName != null ? candidateName : "",
            "jobTitle", title,
            "company", company != null ? company : "",
            "score", score != null ? score : 0,
            "reasoning", reasoning != null ? reasoning : "",
            "expiresAt", expiresAt != null ? expiresAt : "");
        emailDispatcher.sendReal(new EmailRequest(
            candidateEmail, NotificationType.JOB_INVITATION, jobId, null,
            "You're invited to apply for " + title, "job-invitation", model,
            null,
            "You're invited to apply",
            "Your profile is a " + (score != null ? score : 0) + "% match for " + title
                + (company != null && !company.isBlank() ? " at " + company : "")
                + ". Open your invitations to view and apply."));
    }

    private void sendToCandidate(
        NotificationType type, UUID matchId, UUID jobId, CandidateSummary candidate,
        String subject, String template, Map<String, Object> model) {
        EmailRequest request = new EmailRequest(candidate.email(), type, jobId, matchId, subject, template, model);
        if (candidate.isReal()) {
            emailDispatcher.sendReal(request);
        } else {
            // addendum 3.2: sourcing a public GitHub profile for matching is fine;
            // actually emailing them without consent isn't - logged, never sent.
            emailDispatcher.recordSimulated(request);
        }
    }
}
