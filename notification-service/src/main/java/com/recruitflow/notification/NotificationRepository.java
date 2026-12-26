package com.recruitflow.notification;

import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    Page<Notification> findByRelatedJobIdOrderByCreatedAtDesc(UUID relatedJobId, Pageable pageable);

    Page<Notification> findAllByOrderByCreatedAtDesc(Pageable pageable);

    /** In-app inbox for one recipient (candidate or HR user). */
    Page<Notification> findByRecipientEmailIgnoreCaseOrderByCreatedAtDesc(
        String recipientEmail, Pageable pageable);

    long countByRecipientEmailIgnoreCaseAndReadFalse(String recipientEmail);

    @Modifying
    @Query("update Notification n set n.read = true where n.read = false "
        + "and lower(n.recipientEmail) = lower(:recipientEmail)")
    int markAllReadFor(@org.springframework.data.repository.query.Param("recipientEmail")
        String recipientEmail);

    @Modifying
    @Query("update Notification n set n.read = true where n.read = false")
    int markAllRead();
}
