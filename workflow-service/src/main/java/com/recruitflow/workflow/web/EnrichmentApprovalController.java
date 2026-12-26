package com.recruitflow.workflow.web;

import com.recruitflow.common.events.EnrichmentDecision;
import com.recruitflow.workflow.WorkflowService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Workflow Service - Enrichment Approval", description = "HR/admin gate in front of external (GitHub) candidate sourcing, publishes enrichment.decision.made")
@RestController
@RequestMapping("/jobs/{jobId}/enrichment")
@PreAuthorize("hasAnyRole('HR','ADMIN')")
public class EnrichmentApprovalController {

    private final WorkflowService workflowService;

    public EnrichmentApprovalController(WorkflowService workflowService) {
        this.workflowService = workflowService;
    }

    @PostMapping("/approve")
    public EnrichmentApprovalResponse approve(@PathVariable UUID jobId) {
        return workflowService.decideEnrichment(jobId, EnrichmentDecision.APPROVED);
    }

    @PostMapping("/decline")
    public EnrichmentApprovalResponse decline(@PathVariable UUID jobId) {
        return workflowService.decideEnrichment(jobId, EnrichmentDecision.DECLINED);
    }
}
