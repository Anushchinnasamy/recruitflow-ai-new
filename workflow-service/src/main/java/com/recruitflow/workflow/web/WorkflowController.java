package com.recruitflow.workflow.web;

import com.recruitflow.common.events.Decision;
import com.recruitflow.workflow.WorkflowService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Workflow Service", description = "HR approval decisions on ranked matches, publishes decision.made")
@RestController
@RequestMapping("/matches/{matchId}")
@PreAuthorize("hasAnyRole('HR','ADMIN')")
public class WorkflowController {

    private final WorkflowService workflowService;

    public WorkflowController(WorkflowService workflowService) {
        this.workflowService = workflowService;
    }

    @PostMapping("/approve")
    public DecisionResponse approve(@PathVariable UUID matchId, @RequestBody(required = false) DecisionRequest request) {
        return workflowService.decide(matchId, Decision.APPROVED, orEmpty(request));
    }

    @PostMapping("/reject")
    public DecisionResponse reject(@PathVariable UUID matchId, @RequestBody(required = false) DecisionRequest request) {
        return workflowService.decide(matchId, Decision.REJECTED, orEmpty(request));
    }

    @PostMapping("/request-info")
    public DecisionResponse requestInfo(@PathVariable UUID matchId, @RequestBody DecisionRequest request) {
        return workflowService.decide(matchId, Decision.INFO_REQUESTED, request);
    }

    private DecisionRequest orEmpty(DecisionRequest request) {
        return request != null ? request : new DecisionRequest(null);
    }
}
