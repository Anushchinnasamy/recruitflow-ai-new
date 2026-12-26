package com.recruitflow.workflow;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MatchDecisionRepository extends JpaRepository<MatchDecision, UUID> {

    boolean existsByMatchId(UUID matchId);
}
