package com.recruitflow.candidate.web;

import com.recruitflow.candidate.application.ApplicationDetailDtos.ApplicationDetailResponse;
import com.recruitflow.candidate.application.ApplicationDtos.ApplicationResponse;
import com.recruitflow.candidate.application.ApplicationDtos.UpdateStatusRequest;
import com.recruitflow.candidate.application.MessageDtos.MarkReadResponse;
import com.recruitflow.candidate.application.MessageDtos.MessageResponse;
import com.recruitflow.candidate.application.MessageDtos.SendMessageRequest;
import com.recruitflow.candidate.application.MessageDtos.UnreadCountResponse;
import com.recruitflow.candidate.portal.ApplicationInteractionService;
import com.recruitflow.candidate.portal.CandidatePortalService;
import com.recruitflow.candidate.portal.IdentityResolver;
import com.recruitflow.candidate.portal.PortalIdentity;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** HR view of portal applications - HR/ADMIN only (gateway + here). */
@Tag(name = "Applications (HR)", description = "Review, open, message and move candidate applications")
@RestController
@RequestMapping("/applications")
public class HrApplicationController {

    private final CandidatePortalService service;
    private final ApplicationInteractionService interactions;
    private final IdentityResolver identityResolver;

    public HrApplicationController(CandidatePortalService service,
            ApplicationInteractionService interactions, IdentityResolver identityResolver) {
        this.service = service;
        this.interactions = interactions;
        this.identityResolver = identityResolver;
    }

    @GetMapping
    public List<ApplicationResponse> list(
            HttpServletRequest request,
            @RequestParam(required = false) UUID jobId) {
        hr(request);
        return service.hrApplications(jobId);
    }

    /** HR total unread candidate messages across all applications. */
    @GetMapping("/messages/unread-count")
    public UnreadCountResponse unreadCount(HttpServletRequest request) {
        hr(request);
        return interactions.hrUnreadCount();
    }

    /**
     * Application detail: extracted profile, resume text/metadata, skills,
     * match reasoning. Opening it records viewedAt + VIEWED timeline entry
     * (idempotent - only the first open stamps it).
     */
    @GetMapping("/{id}")
    public ApplicationDetailResponse detail(HttpServletRequest request, @PathVariable UUID id) {
        return interactions.hrDetail(hr(request), id);
    }

    /** Explicit "HR opened this" signal; idempotent. */
    @PostMapping("/{id}/viewed")
    public ApplicationResponse viewed(HttpServletRequest request, @PathVariable UUID id) {
        return interactions.markViewed(hr(request), id);
    }

    @PatchMapping("/{id}/status")
    public ApplicationResponse updateStatus(
            HttpServletRequest request, @PathVariable UUID id,
            @RequestBody UpdateStatusRequest body) {
        hr(request);
        return service.updateStatus(id, body != null ? body.status() : null,
            body != null ? body.note() : null);
    }

    @GetMapping("/{id}/messages")
    public List<MessageResponse> messages(HttpServletRequest request, @PathVariable UUID id) {
        hr(request);
        return interactions.hrMessages(id);
    }

    @PostMapping("/{id}/messages")
    public ResponseEntity<MessageResponse> sendMessage(HttpServletRequest request,
            @PathVariable UUID id, @RequestBody SendMessageRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(interactions.hrSend(hr(request), id, body));
    }

    /** Request more information: creates an INFO_REQUEST message + notifies candidate. */
    @PostMapping("/{id}/request-info")
    public ResponseEntity<MessageResponse> requestInfo(HttpServletRequest request,
            @PathVariable UUID id, @RequestBody SendMessageRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(interactions.hrRequestInfo(hr(request), id, body));
    }

    /** Mark the candidate's messages in this thread read (HR side). */
    @PostMapping("/{id}/messages/read")
    public MarkReadResponse markRead(HttpServletRequest request, @PathVariable UUID id) {
        hr(request);
        return interactions.hrMarkRead(id);
    }

    private PortalIdentity hr(HttpServletRequest request) {
        return identityResolver.require(request, "HR", "ADMIN");
    }
}
