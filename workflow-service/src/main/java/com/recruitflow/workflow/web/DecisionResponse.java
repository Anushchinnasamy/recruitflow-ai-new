package com.recruitflow.workflow.web;

import com.recruitflow.common.events.Decision;
import com.recruitflow.workflow.MatchDecision;
import java.time.Instant;
import java.util.UUID;

public record DecisionResponse(
    UUID id, UUID matchId, UUID jobId, UUID candidateId,
    Decision decision, String hrNotes, String actor, Instant createdAt
) {

    public static DecisionResponse from(MatchDecision d) {
        return new DecisionResponse(
            d.getId(), d.getMatchId(), d.getJobId(), d.getCandidateId(),
            d.getDecision(), d.getHrNotes(), d.getActor(), d.getCreatedAt()
        );
    }
}
