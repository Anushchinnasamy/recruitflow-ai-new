package com.recruitflow.candidate.application;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface JobApplicationRepository extends JpaRepository<JobApplication, UUID> {

    boolean existsByCandidateEmailAndJobId(String candidateEmail, UUID jobId);

    List<JobApplication> findByCandidateEmailOrderByAppliedAtDesc(String candidateEmail);

    List<JobApplication> findByJobIdOrderByAppliedAtDesc(UUID jobId);

    List<JobApplication> findAllByOrderByAppliedAtDesc();

    Optional<JobApplication> findByCandidateIdAndJobId(UUID candidateId, UUID jobId);

    /** Atomic first-view stamp: 1 only for the caller that wins the first open. */
    @Modifying(clearAutomatically = true)
    @Query("update JobApplication a set a.viewedAt = :now, a.viewedByEmail = :email "
        + "where a.id = :id and a.viewedAt is null")
    int markViewedIfUnviewed(@Param("id") UUID id, @Param("now") Instant now,
        @Param("email") String email);
}
