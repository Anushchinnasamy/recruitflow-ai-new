package com.recruitflow.matching.ranking;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AwaitingEnrichmentRepository extends JpaRepository<AwaitingEnrichment, UUID> {

    /** Only blocking rows have a deadline - advisory rows sit until HR decides, no forced timeout. */
    List<AwaitingEnrichment> findByRequestedAtBeforeAndBlockingTrue(Instant cutoff);

    /** Only blocking rows should auto-resume on a new candidate - re-ranking an advisory row would silently overwrite a shortlist HR may have already reviewed/decided on. */
    List<AwaitingEnrichment> findByBlockingTrue();
}
