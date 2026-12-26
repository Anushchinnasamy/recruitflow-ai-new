package com.recruitflow.matching.ranking;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JobCandidateMatchRepository extends JpaRepository<JobCandidateMatch, UUID> {

    Page<JobCandidateMatch> findByJobIdOrderByScoreDesc(UUID jobId, Pageable pageable);

    /** Unpaged - used for the weak-quality check (RankingService), which needs every match, not a page of them. */
    List<JobCandidateMatch> findByJobId(UUID jobId);

    Page<JobCandidateMatch> findByJobIdAndExceptionReasonIsNotNullOrderByScoreDesc(UUID jobId, Pageable pageable);

    /** Reprocessing a job.created (e.g. consumer-group replay) should overwrite, not duplicate. */
    void deleteByJobId(UUID jobId);

    /** Re-ranking replaces suggestions only - real applicants (APPLIED) are never wiped. */
    void deleteByJobIdAndMatchOrigin(UUID jobId, MatchOrigin matchOrigin);

    List<JobCandidateMatch> findByJobIdAndMatchOrigin(UUID jobId, MatchOrigin matchOrigin);

    /** Pipeline board + analytics count actual applicants only. */
    List<JobCandidateMatch> findByMatchOrigin(MatchOrigin matchOrigin);

    /** The feedback loop's "remaining PENDING candidates" (design doc Phase 7). */
    List<JobCandidateMatch> findByJobIdAndDecisionIsNull(UUID jobId);

    Optional<JobCandidateMatch> findByJobIdAndCandidateId(UUID jobId, UUID candidateId);
}
