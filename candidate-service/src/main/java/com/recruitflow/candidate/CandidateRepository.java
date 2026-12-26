package com.recruitflow.candidate;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CandidateRepository extends JpaRepository<Candidate, UUID> {

    boolean existsBySourceAndExternalRef(CandidateSource source, String externalRef);

    Optional<Candidate> findBySourceAndExternalRef(CandidateSource source, String externalRef);
}
