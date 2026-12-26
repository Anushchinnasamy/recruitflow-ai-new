package com.recruitflow.candidate.application;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ApplicationMessageRepository extends JpaRepository<ApplicationMessage, UUID> {

    List<ApplicationMessage> findByApplicationIdOrderByCreatedAtAsc(UUID applicationId);

    /** Unread for one application from the given sender roles (the other side). */
    long countByApplicationIdAndSenderRoleInAndReadAtIsNull(
        UUID applicationId, Collection<String> senderRoles);

    /** Batch unread lookup for application lists; grouped in memory by caller. */
    List<ApplicationMessage> findByApplicationIdInAndSenderRoleInAndReadAtIsNull(
        Collection<UUID> applicationIds, Collection<String> senderRoles);

    /** HR-side total unread (everything candidates sent, unread). */
    long countBySenderRoleAndReadAtIsNull(String senderRole);

    /** Candidate total unread across all their applications. */
    long countByCandidateEmailAndSenderRoleInAndReadAtIsNull(
        String candidateEmail, Collection<String> senderRoles);

    @Modifying
    @Query("update ApplicationMessage m set m.readAt = :now where m.applicationId = :applicationId "
        + "and m.senderRole in :senderRoles and m.readAt is null")
    int markRead(@Param("applicationId") UUID applicationId,
        @Param("senderRoles") Collection<String> senderRoles, @Param("now") Instant now);
}
