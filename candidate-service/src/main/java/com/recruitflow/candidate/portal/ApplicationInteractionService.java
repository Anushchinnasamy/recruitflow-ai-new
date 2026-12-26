package com.recruitflow.candidate.portal;

import com.recruitflow.candidate.Candidate;
import com.recruitflow.candidate.CandidateRepository;
import com.recruitflow.candidate.CandidateSource;
import com.recruitflow.candidate.application.ApplicationDetailDtos.ApplicationDetailResponse;
import com.recruitflow.candidate.application.ApplicationDetailDtos.ExtractedProfile;
import com.recruitflow.candidate.application.ApplicationDetailDtos.MatchDetail;
import com.recruitflow.candidate.application.ApplicationDetailDtos.ResumeDetail;
import com.recruitflow.candidate.application.ApplicationDtos.ApplicationResponse;
import com.recruitflow.candidate.application.ApplicationMessage;
import com.recruitflow.candidate.application.ApplicationMessageRepository;
import com.recruitflow.candidate.application.ApplicationTimeline;
import com.recruitflow.candidate.application.ApplicationTimelineRepository;
import com.recruitflow.candidate.application.JobApplication;
import com.recruitflow.candidate.application.JobApplicationRepository;
import com.recruitflow.candidate.application.MessageDtos.MarkReadResponse;
import com.recruitflow.candidate.application.MessageDtos.MessageResponse;
import com.recruitflow.candidate.application.MessageDtos.SendMessageRequest;
import com.recruitflow.candidate.application.MessageDtos.UnreadCountResponse;
import com.recruitflow.candidate.client.PortalClients;
import com.recruitflow.common.exception.NotFoundException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * HR opening an application (viewed), HR application detail (extracted
 * profile / resume / match reasoning) and the per-application HR &lt;-&gt;
 * candidate message thread, including HR request-info as a message.
 * Role checks happen in the controllers (IdentityResolver); ownership
 * (candidate sees only their own application) is enforced here.
 */
@Service
public class ApplicationInteractionService {

    static final List<String> HR_SENDER_ROLES = List.of("HR", "ADMIN");
    static final List<String> CANDIDATE_SENDER_ROLES = List.of("CANDIDATE");
    private static final int MAX_BODY_CHARS = 5000;

    private final JobApplicationRepository applicationRepository;
    private final ApplicationTimelineRepository timelineRepository;
    private final ApplicationMessageRepository messageRepository;
    private final CandidateRepository candidateRepository;
    private final PortalClients clients;

    public ApplicationInteractionService(JobApplicationRepository applicationRepository,
            ApplicationTimelineRepository timelineRepository,
            ApplicationMessageRepository messageRepository,
            CandidateRepository candidateRepository,
            PortalClients clients) {
        this.applicationRepository = applicationRepository;
        this.timelineRepository = timelineRepository;
        this.messageRepository = messageRepository;
        this.candidateRepository = candidateRepository;
        this.clients = clients;
    }

    // ---------- viewed + detail (HR) ----------

    /**
     * Records the first HR open: viewedAt/viewedByEmail + one VIEWED timeline
     * entry. Idempotent - later opens return the application unchanged.
     */
    @Transactional
    public ApplicationResponse markViewed(PortalIdentity hr, UUID applicationId) {
        return toResponse(recordViewed(hr, applicationId), true);
    }

    /** HR detail; opening it also records viewed (idempotently, as above). */
    @Transactional
    public ApplicationDetailResponse hrDetail(PortalIdentity hr, UUID applicationId) {
        return detail(recordViewed(hr, applicationId), true);
    }

    /** Candidate's own application detail (does not touch viewedAt). */
    @Transactional(readOnly = true)
    public ApplicationDetailResponse candidateDetail(PortalIdentity candidate, UUID applicationId) {
        return detail(requireOwnApplication(candidate, applicationId), false);
    }

    private JobApplication recordViewed(PortalIdentity hr, UUID applicationId) {
        JobApplication application = requireApplication(applicationId);
        if (application.getViewedAt() == null
                && applicationRepository.markViewedIfUnviewed(
                    applicationId, Instant.now(), hr.email()) == 1) {
            // Only the winning first open writes the VIEWED timeline entry.
            timelineRepository.save(new ApplicationTimeline(applicationId,
                application.getStatus(), "VIEWED", "Application viewed by HR"));
            return requireApplication(applicationId);
        }
        return application;
    }

    private ApplicationDetailResponse detail(JobApplication application, boolean hrViewer) {
        Candidate candidate = candidateRepository.findById(application.getCandidateId())
            .or(() -> candidateRepository.findBySourceAndExternalRef(
                CandidateSource.APPLICATION, application.getCandidateEmail()))
            .orElse(null);
        Map<String, Object> s = candidate != null && candidate.getStructured() != null
            ? candidate.getStructured() : Map.of();

        Map<String, Object> structured = new LinkedHashMap<>(s);
        String resumeText = str(structured.remove("resume_text"));
        List<String> skills = stringList(s.get("skills"));
        ExtractedProfile profile = new ExtractedProfile(
            candidate != null ? candidate.getName() : application.getCandidateName(),
            application.getCandidateEmail(),
            firstNonBlank(str(s.get("phone")), application.getPhone()),
            str(s.get("location")), str(s.get("current_role")),
            numberOrNull(s.get("years_exp")), str(s.get("seniority")),
            str(s.get("summary")), str(s.get("linkedin")), str(s.get("github")),
            skills, stringList(s.get("education")), stringList(s.get("companies")),
            structured);

        String resumeFileName = firstNonBlank(str(s.get("resume_file_name")),
            application.getResumeFileName());
        ResumeDetail resume = new ResumeDetail(
            resumeFileName != null || resumeText != null,
            resumeFileName, parseInstant(str(s.get("resume_uploaded_at"))),
            contentTypeFor(resumeFileName), null, str(s.get("ai_provider")), resumeText);

        MatchDetail match = new MatchDetail(application.getMatchScore(),
            application.getReasoning(),
            application.getConcerns() != null ? application.getConcerns() : List.of(),
            application.getAiProvider());

        ApplicationResponse response = toResponse(application, hrViewer);
        return new ApplicationDetailResponse(response, profile, skills, resume, resumeText,
            match, application.getViewedAt(),
            hrViewer ? application.getViewedByEmail() : null,
            response.unreadMessageCount());
    }

    // ---------- messaging ----------

    @Transactional(readOnly = true)
    public List<MessageResponse> hrMessages(UUID applicationId) {
        requireApplication(applicationId);
        return messages(applicationId);
    }

    @Transactional(readOnly = true)
    public List<MessageResponse> candidateMessages(PortalIdentity candidate, UUID applicationId) {
        requireOwnApplication(candidate, applicationId);
        return messages(applicationId);
    }

    private List<MessageResponse> messages(UUID applicationId) {
        return messageRepository.findByApplicationIdOrderByCreatedAtAsc(applicationId)
            .stream().map(MessageResponse::from).toList();
    }

    @Transactional
    public MessageResponse hrSend(PortalIdentity hr, UUID applicationId, SendMessageRequest request) {
        return send(hr, requireApplication(applicationId), request, ApplicationMessage.KIND_MESSAGE);
    }

    @Transactional
    public MessageResponse candidateSend(PortalIdentity candidate, UUID applicationId,
            SendMessageRequest request) {
        return send(candidate, requireOwnApplication(candidate, applicationId), request,
            ApplicationMessage.KIND_MESSAGE);
    }

    /**
     * HR request-info on an application: creates an INFO_REQUEST message in
     * the thread (candidate can reply there), a timeline entry, and notifies
     * the candidate in-app + by email via notification-service.
     */
    @Transactional
    public MessageResponse hrRequestInfo(PortalIdentity hr, UUID applicationId,
            SendMessageRequest request) {
        return send(hr, requireApplication(applicationId), request,
            ApplicationMessage.KIND_INFO_REQUEST);
    }

    /**
     * Internal (service-to-service, gateway-blocked): workflow-service's
     * match-level request-info mirrors into the thread when a portal
     * application exists for that candidate+job. No notification here -
     * decision.made already emails/notifies the candidate for that path.
     * Returns null when there is no portal application (sourced candidate).
     */
    @Transactional
    public MessageResponse internalRequestInfo(UUID jobId, UUID candidateId, String body,
            String senderEmail, String senderName) {
        JobApplication application = applicationRepository
            .findByCandidateIdAndJobId(candidateId, jobId).orElse(null);
        if (application == null) {
            return null;
        }
        String text = validateBody(body);
        ApplicationMessage message = messageRepository.save(new ApplicationMessage(
            application.getId(), application.getCandidateEmail(), "HR",
            senderEmail != null ? senderEmail : "hr@recruitflow.ai", senderName,
            ApplicationMessage.KIND_INFO_REQUEST, text));
        timelineRepository.save(new ApplicationTimeline(application.getId(),
            application.getStatus(), "INFO_REQUESTED", "HR requested more information"));
        return MessageResponse.from(message, false);
    }

    private MessageResponse send(PortalIdentity sender, JobApplication application,
            SendMessageRequest request, String kind) {
        String body = validateBody(request != null ? request.resolvedBody() : null);
        ApplicationMessage message = messageRepository.save(new ApplicationMessage(
            application.getId(), application.getCandidateEmail(), sender.role(),
            sender.email(), sender.name(), kind, body));
        if (ApplicationMessage.KIND_INFO_REQUEST.equals(kind)) {
            timelineRepository.save(new ApplicationTimeline(application.getId(),
                application.getStatus(), "INFO_REQUESTED", "HR requested more information"));
        }
        boolean dispatched = clients.notifyApplicationMessage(
            application.getId(), application.getJobId(), application.getJobTitle(),
            application.getCandidateName(), application.getCandidateEmail(),
            sender.role(), sender.email(), sender.name(), kind, body);
        return MessageResponse.from(message, dispatched);
    }

    // ---------- unread / mark read ----------

    @Transactional
    public MarkReadResponse hrMarkRead(UUID applicationId) {
        requireApplication(applicationId);
        int marked = messageRepository.markRead(applicationId, CANDIDATE_SENDER_ROLES, Instant.now());
        return new MarkReadResponse(applicationId, marked,
            messageRepository.countByApplicationIdAndSenderRoleInAndReadAtIsNull(
                applicationId, CANDIDATE_SENDER_ROLES));
    }

    @Transactional
    public MarkReadResponse candidateMarkRead(PortalIdentity candidate, UUID applicationId) {
        requireOwnApplication(candidate, applicationId);
        int marked = messageRepository.markRead(applicationId, HR_SENDER_ROLES, Instant.now());
        return new MarkReadResponse(applicationId, marked,
            messageRepository.countByApplicationIdAndSenderRoleInAndReadAtIsNull(
                applicationId, HR_SENDER_ROLES));
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse hrUnreadCount() {
        return new UnreadCountResponse(
            messageRepository.countBySenderRoleAndReadAtIsNull("CANDIDATE"));
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse candidateUnreadCount(PortalIdentity candidate) {
        return new UnreadCountResponse(messageRepository
            .countByCandidateEmailAndSenderRoleInAndReadAtIsNull(candidate.email(), HR_SENDER_ROLES));
    }

    // ---------- helpers ----------

    private JobApplication requireApplication(UUID applicationId) {
        return applicationRepository.findById(applicationId)
            .orElseThrow(() -> new NotFoundException("Application not found: " + applicationId));
    }

    private JobApplication requireOwnApplication(PortalIdentity candidate, UUID applicationId) {
        return applicationRepository.findById(applicationId)
            .filter(a -> a.getCandidateEmail().equalsIgnoreCase(candidate.email()))
            .orElseThrow(() -> new NotFoundException("Application not found: " + applicationId));
    }

    private ApplicationResponse toResponse(JobApplication application, boolean hrViewer) {
        long unread = messageRepository.countByApplicationIdAndSenderRoleInAndReadAtIsNull(
            application.getId(), hrViewer ? CANDIDATE_SENDER_ROLES : HR_SENDER_ROLES);
        return ApplicationResponse.from(application,
            timelineRepository.findByApplicationIdOrderByCreatedAtAsc(application.getId()), unread);
    }

    private String validateBody(String body) {
        if (body == null || body.isBlank()) {
            throw new IllegalArgumentException("message body is required");
        }
        String trimmed = body.trim();
        if (trimmed.length() > MAX_BODY_CHARS) {
            throw new IllegalArgumentException(
                "message body must be " + MAX_BODY_CHARS + " characters or fewer");
        }
        return trimmed;
    }

    private String contentTypeFor(String fileName) {
        if (fileName == null) {
            return null;
        }
        String lower = fileName.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".docx")) {
            return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        }
        if (lower.endsWith(".doc")) return "application/msword";
        if (lower.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }

    private Instant parseInstant(String value) {
        if (value == null) {
            return null;
        }
        try {
            return Instant.parse(value);
        } catch (Exception ignored) {
            return null;
        }
    }

    private String str(Object value) {
        return value != null && !value.toString().isBlank() ? value.toString() : null;
    }

    private String firstNonBlank(String a, String b) {
        return a != null && !a.isBlank() ? a : b;
    }

    private List<String> stringList(Object value) {
        if (value instanceof List<?> list) {
            return list.stream().map(String::valueOf).filter(v -> !v.isBlank()).toList();
        }
        if (value instanceof String text && !text.isBlank()) {
            return List.of(text.split("\\s*,\\s*"));
        }
        return List.of();
    }

    private Double numberOrNull(Object value) {
        if (value instanceof Number n) {
            return n.doubleValue();
        }
        if (value instanceof String text) {
            try {
                return Double.parseDouble(text.trim());
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }
}
