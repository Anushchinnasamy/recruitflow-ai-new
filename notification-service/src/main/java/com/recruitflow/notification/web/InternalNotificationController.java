package com.recruitflow.notification.web;

import com.recruitflow.notification.NotificationOrchestrator;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Internal service-to-service endpoint (not routed through the gateway). */
@Tag(name = "Notification Service - Internal", description = "HR alerts triggered by peer services")
@RestController
public class InternalNotificationController {

    private final NotificationOrchestrator orchestrator;

    public InternalNotificationController(NotificationOrchestrator orchestrator) {
        this.orchestrator = orchestrator;
    }

    public record ApplicationReceivedRequest(
        UUID jobId,
        String jobTitle,
        String candidateName,
        String candidateEmail,
        UUID applicationId,
        Integer matchScore
    ) {
    }

    public record ApplicationMessageRequest(
        UUID applicationId,
        UUID jobId,
        String jobTitle,
        String candidateName,
        String candidateEmail,
        String senderRole,
        String senderEmail,
        String senderName,
        String kind,
        String body
    ) {
    }

    /** Thread message / request-info: in-app notification + email (SMTP or log-only). */
    @PostMapping("/notifications/internal/application-message")
    public ResponseEntity<Void> applicationMessage(@RequestBody ApplicationMessageRequest request) {
        if (request == null || request.applicationId() == null || request.jobId() == null) {
            throw new IllegalArgumentException("applicationId and jobId are required");
        }
        orchestrator.onApplicationMessage(request.applicationId(), request.jobId(),
            request.jobTitle(), request.candidateName(), request.candidateEmail(),
            request.senderRole(), request.senderEmail(), request.senderName(),
            request.kind(), request.body());
        return ResponseEntity.accepted().build();
    }

    public record JobInvitationRequest(
        UUID invitationId,
        UUID jobId,
        String jobTitle,
        String company,
        String candidateName,
        String candidateEmail,
        Integer score,
        String reasoning,
        String expiresAt
    ) {
    }

    /** Job invitation: in-app notification + email (SMTP or log-only). */
    @PostMapping("/notifications/internal/job-invitation")
    public ResponseEntity<Void> jobInvitation(@RequestBody JobInvitationRequest request) {
        if (request == null || request.jobId() == null
                || request.candidateEmail() == null || request.candidateEmail().isBlank()) {
            throw new IllegalArgumentException("jobId and candidateEmail are required");
        }
        orchestrator.onJobInvitation(request.invitationId(), request.jobId(),
            request.jobTitle(), request.company(), request.candidateName(),
            request.candidateEmail(), request.score(), request.reasoning(),
            request.expiresAt());
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/notifications/internal/application-received")
    public ResponseEntity<Void> applicationReceived(@RequestBody ApplicationReceivedRequest request) {
        if (request == null || request.jobId() == null) {
            throw new IllegalArgumentException("jobId is required");
        }
        orchestrator.onApplicationReceived(request.jobId(), request.jobTitle(),
            request.candidateName(), request.candidateEmail(), request.matchScore());
        return ResponseEntity.accepted().build();
    }
}
