package com.recruitflow.candidate.web;

import com.recruitflow.candidate.application.MessageDtos.MessageResponse;
import com.recruitflow.candidate.portal.ApplicationInteractionService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal service-to-service endpoint (gateway blocks /applications/internal/**;
 * same direct-call trust model as notification-service's internal endpoint).
 * workflow-service mirrors its match-level request-info into the application
 * thread through here.
 */
@Tag(name = "Applications - Internal", description = "Thread writes triggered by peer services")
@RestController
public class InternalApplicationController {

    private final ApplicationInteractionService interactions;

    public InternalApplicationController(ApplicationInteractionService interactions) {
        this.interactions = interactions;
    }

    public record InternalRequestInfoRequest(
        UUID jobId,
        UUID candidateId,
        String body,
        String senderEmail,
        String senderName
    ) {
    }

    /** 201 with the created message, or 204 when no portal application exists. */
    @PostMapping("/applications/internal/request-info")
    public ResponseEntity<MessageResponse> requestInfo(
            @RequestBody InternalRequestInfoRequest request) {
        if (request == null || request.jobId() == null || request.candidateId() == null) {
            throw new IllegalArgumentException("jobId and candidateId are required");
        }
        MessageResponse message = interactions.internalRequestInfo(request.jobId(),
            request.candidateId(), request.body(), request.senderEmail(), request.senderName());
        return message != null
            ? ResponseEntity.status(HttpStatus.CREATED).body(message)
            : ResponseEntity.noContent().build();
    }
}
