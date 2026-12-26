package com.recruitflow.candidate.invitation;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JobInvitationRepository extends JpaRepository<JobInvitation, UUID> {

    Optional<JobInvitation> findByJobIdAndCandidateId(UUID jobId, UUID candidateId);

    List<JobInvitation> findByCandidateEmailIgnoreCaseOrderByCreatedAtDesc(String candidateEmail);

    List<JobInvitation> findByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    List<JobInvitation> findByJobIdOrderByCreatedAtDesc(UUID jobId);

    /** Rate limit: max invitations per candidate in a rolling window. */
    long countByCandidateIdAndCreatedAtAfter(UUID candidateId, Instant after);
}
