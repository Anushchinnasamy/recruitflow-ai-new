package com.recruitflow.workflow.web;

import com.recruitflow.workflow.AuditLog;
import java.time.Instant;
import java.util.UUID;

public record AuditEntryResponse(
    UUID id, UUID jobId, UUID matchId, String action, String actor, String details, Instant createdAt
) {

    public static AuditEntryResponse from(AuditLog log) {
        return new AuditEntryResponse(
            log.getId(), log.getJobId(), log.getMatchId(), log.getAction(),
            log.getActor(), log.getDetails(), log.getCreatedAt()
        );
    }
}
