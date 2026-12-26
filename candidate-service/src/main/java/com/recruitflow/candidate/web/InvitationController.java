package com.recruitflow.candidate.web;

import com.recruitflow.candidate.invitation.InvitationDtos.CreateInvitationRequest;
import com.recruitflow.candidate.invitation.InvitationDtos.CreateInvitationResult;
import com.recruitflow.candidate.invitation.InvitationDtos.HrJobInvitationsResponse;
import com.recruitflow.candidate.invitation.InvitationDtos.InvitationResponse;
import com.recruitflow.candidate.invitation.InvitationDtos.InvitationStats;
import com.recruitflow.candidate.invitation.InvitationService;
import com.recruitflow.candidate.portal.IdentityResolver;
import com.recruitflow.candidate.portal.PortalIdentity;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Job invitations: candidate inbox (CANDIDATE), HR list + conversion stats
 * (HR/ADMIN), and the internal create matching-service calls after ranking
 * (direct service-to-service only - the gateway never routes /internal/**).
 */
@Tag(name = "Job Invitations", description = "Strong-match invitations to apply")
@RestController
public class InvitationController {

    private final InvitationService service;
    private final IdentityResolver identityResolver;

    public InvitationController(InvitationService service, IdentityResolver identityResolver) {
        this.service = service;
        this.identityResolver = identityResolver;
    }

    @PostMapping("/internal/invitations")
    public ResponseEntity<CreateInvitationResult> createInternal(
            @RequestBody CreateInvitationRequest request) {
        CreateInvitationResult result = service.createInternal(request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(result);
    }

    @GetMapping("/candidate/invitations")
    public List<InvitationResponse> myInvitations(HttpServletRequest request) {
        return service.myInvitations(candidate(request));
    }

    @PostMapping("/candidate/invitations/{id}/viewed")
    public InvitationResponse viewed(HttpServletRequest request, @PathVariable UUID id) {
        return service.markViewed(candidate(request), id);
    }

    @PostMapping("/candidate/invitations/{id}/decline")
    public InvitationResponse decline(HttpServletRequest request, @PathVariable UUID id) {
        return service.decline(candidate(request), id);
    }

    @GetMapping("/jobs/{jobId}/invitations")
    public HrJobInvitationsResponse hrJobInvitations(
            HttpServletRequest request, @PathVariable UUID jobId) {
        hr(request);
        return service.hrJobInvitations(jobId);
    }

    @GetMapping("/jobs/{jobId}/invitations/stats")
    public InvitationStats hrJobInvitationStats(
            HttpServletRequest request, @PathVariable UUID jobId) {
        hr(request);
        return service.hrJobInvitationStats(jobId);
    }

    private PortalIdentity candidate(HttpServletRequest request) {
        return identityResolver.require(request, "CANDIDATE");
    }

    private PortalIdentity hr(HttpServletRequest request) {
        return identityResolver.require(request, "HR", "ADMIN");
    }
}
