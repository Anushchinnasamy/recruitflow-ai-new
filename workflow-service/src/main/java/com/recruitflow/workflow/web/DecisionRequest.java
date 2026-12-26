package com.recruitflow.workflow.web;

/**
 * No `actor` field (Phase 7a removed it): trusting a client-supplied "who am I" string
 * defeats the point of real authentication. The actor is now always derived from the
 * authenticated principal (the JWT's subject) inside WorkflowService.decide().
 */
public record DecisionRequest(String hrNotes) {
}
