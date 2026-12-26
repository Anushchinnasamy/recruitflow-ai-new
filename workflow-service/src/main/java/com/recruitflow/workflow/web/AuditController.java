package com.recruitflow.workflow.web;

import com.recruitflow.common.web.PagedResult;
import com.recruitflow.workflow.WorkflowService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * The addendum's table says "HR (own jobs), ADMIN (all)" - only the ADMIN-vs-HR role
 * split is enforced here. Per-job ownership isn't: Job entity (Job Service) has no
 * "posted by" field yet, since auth didn't exist when Phase 4 built it, and wiring that
 * through would mean extending Job's schema and propagating owner identity through
 * job.created - a real, known gap, not a silent oversight. Any HR user can currently
 * see any job's audit trail.
 */
@Tag(name = "Workflow Service - Audit", description = "Audit trail per job: who decided what, and when")
@RestController
@PreAuthorize("hasAnyRole('HR','ADMIN')")
public class AuditController {

    private final WorkflowService workflowService;

    public AuditController(WorkflowService workflowService) {
        this.workflowService = workflowService;
    }

    @GetMapping("/jobs/{jobId}/audit")
    public PagedResult<AuditEntryResponse> audit(
        @PathVariable UUID jobId, @PageableDefault(size = 20) Pageable pageable) {
        return PagedResult.from(workflowService.getAudit(jobId, pageable), AuditEntryResponse::from);
    }
}
