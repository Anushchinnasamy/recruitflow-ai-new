package com.recruitflow.candidate.web;

import com.recruitflow.candidate.application.ApplicationDtos.ApplicationResponse;
import com.recruitflow.candidate.application.ApplicationDtos.CreateApplicationRequest;
import com.recruitflow.candidate.application.ApplicationDetailDtos.ApplicationDetailResponse;
import com.recruitflow.candidate.application.MessageDtos.MarkReadResponse;
import com.recruitflow.candidate.application.MessageDtos.MessageResponse;
import com.recruitflow.candidate.application.MessageDtos.SendMessageRequest;
import com.recruitflow.candidate.application.MessageDtos.UnreadCountResponse;
import com.recruitflow.candidate.portal.ApplicationInteractionService;
import com.recruitflow.candidate.portal.CandidatePortalService;
import com.recruitflow.candidate.portal.CandidateProfileResponse;
import com.recruitflow.candidate.portal.IdentityResolver;
import com.recruitflow.candidate.portal.PortalIdentity;
import com.recruitflow.candidate.portal.UpdateProfileRequest;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Careers-portal candidate endpoints - CANDIDATE role only (gateway + here). */
@Tag(name = "Candidate Portal", description = "Candidate profile, resume and applications")
@RestController
@RequestMapping("/candidate")
public class CandidatePortalController {

    private final CandidatePortalService service;
    private final ApplicationInteractionService interactions;
    private final IdentityResolver identityResolver;

    public CandidatePortalController(CandidatePortalService service,
            ApplicationInteractionService interactions, IdentityResolver identityResolver) {
        this.service = service;
        this.interactions = interactions;
        this.identityResolver = identityResolver;
    }

    @GetMapping("/profile")
    public CandidateProfileResponse profile(HttpServletRequest request) {
        return service.getProfile(candidate(request));
    }

    @PutMapping("/profile")
    public CandidateProfileResponse updateProfile(
            HttpServletRequest request, @RequestBody UpdateProfileRequest body) {
        return service.updateProfile(candidate(request), body);
    }

    @PostMapping(value = "/resume", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public CandidateProfileResponse uploadResume(
            HttpServletRequest request,
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "resume", required = false) MultipartFile resume) {
        return service.uploadResume(candidate(request), file != null ? file : resume);
    }

    @DeleteMapping("/resume")
    public CandidateProfileResponse deleteResume(HttpServletRequest request) {
        return service.deleteResume(candidate(request));
    }

    @PostMapping("/applications")
    public ResponseEntity<ApplicationResponse> apply(
            HttpServletRequest request, @RequestBody CreateApplicationRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(service.apply(candidate(request), body));
    }

    @GetMapping("/applications")
    public List<ApplicationResponse> myApplications(HttpServletRequest request) {
        return service.myApplications(candidate(request));
    }

    /** Own application detail incl. viewedAt, status timeline, resume + match reasoning. */
    @GetMapping("/applications/{id}")
    public ApplicationDetailResponse applicationDetail(
            HttpServletRequest request, @PathVariable UUID id) {
        return interactions.candidateDetail(candidate(request), id);
    }

    @GetMapping("/applications/{id}/messages")
    public List<MessageResponse> messages(HttpServletRequest request, @PathVariable UUID id) {
        return interactions.candidateMessages(candidate(request), id);
    }

    @PostMapping("/applications/{id}/messages")
    public ResponseEntity<MessageResponse> sendMessage(HttpServletRequest request,
            @PathVariable UUID id, @RequestBody SendMessageRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(interactions.candidateSend(candidate(request), id, body));
    }

    /** Mark HR's messages in this thread read (candidate side). */
    @PostMapping("/applications/{id}/messages/read")
    public MarkReadResponse markRead(HttpServletRequest request, @PathVariable UUID id) {
        return interactions.candidateMarkRead(candidate(request), id);
    }

    /** Candidate total unread HR messages across all their applications. */
    @GetMapping({"/messages/unread-count", "/applications/unread-count"})
    public UnreadCountResponse unreadCount(HttpServletRequest request) {
        return interactions.candidateUnreadCount(candidate(request));
    }

    @PostMapping("/applications/{id}/withdraw")
    public ApplicationResponse withdraw(HttpServletRequest request, @PathVariable UUID id) {
        return service.withdraw(candidate(request), id);
    }

    private PortalIdentity candidate(HttpServletRequest request) {
        return identityResolver.require(request, "CANDIDATE");
    }
}
