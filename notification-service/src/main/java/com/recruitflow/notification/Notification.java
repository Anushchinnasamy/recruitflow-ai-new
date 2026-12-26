package com.recruitflow.notification;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * The notification log (addendum section 4). Written once, after the outcome (send
 * attempt or simulation) is already known - see NotificationStatus. relatedMatchId is
 * null for HR_SHORTLIST_READY (that trigger is matching.completed, job-level only, no
 * single match involved).
 */
@Entity
@Table(name = "notification")
public class Notification {

    @Id
    private UUID id;

    @Column(name = "recipient_email", nullable = false)
    private String recipientEmail;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private NotificationType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private NotificationStatus status;

    @Column(name = "related_job_id", nullable = false)
    private UUID relatedJobId;

    @Column(name = "related_match_id")
    private UUID relatedMatchId;

    /** Portal application this notification is about (message notifications). */
    @Column(name = "related_application_id")
    private UUID relatedApplicationId;

    /** In-app title/body; null on older rows (derived from type when read). */
    @Column
    private String title;

    @Column(columnDefinition = "text")
    private String message;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "sent_at")
    private Instant sentAt;

    @Column(name = "read_flag", nullable = false, columnDefinition = "boolean not null default false")
    private boolean read;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Notification() {
        // JPA
    }

    public Notification(
        String recipientEmail, NotificationType type, NotificationStatus status,
        UUID relatedJobId, UUID relatedMatchId, int attempts, Instant sentAt) {
        this(recipientEmail, type, status, relatedJobId, relatedMatchId, null, null, null,
            attempts, sentAt);
    }

    public Notification(
        String recipientEmail, NotificationType type, NotificationStatus status,
        UUID relatedJobId, UUID relatedMatchId, UUID relatedApplicationId,
        String title, String message, int attempts, Instant sentAt) {
        this.id = UUID.randomUUID();
        this.recipientEmail = recipientEmail;
        this.type = type;
        this.status = status;
        this.relatedJobId = relatedJobId;
        this.relatedMatchId = relatedMatchId;
        this.relatedApplicationId = relatedApplicationId;
        this.title = title;
        this.message = message;
        this.attempts = attempts;
        this.sentAt = sentAt;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getRecipientEmail() {
        return recipientEmail;
    }

    public NotificationType getType() {
        return type;
    }

    public NotificationStatus getStatus() {
        return status;
    }

    public UUID getRelatedJobId() {
        return relatedJobId;
    }

    public UUID getRelatedMatchId() {
        return relatedMatchId;
    }

    public UUID getRelatedApplicationId() {
        return relatedApplicationId;
    }

    public String getTitle() {
        return title;
    }

    public String getMessage() {
        return message;
    }

    public int getAttempts() {
        return attempts;
    }

    public Instant getSentAt() {
        return sentAt;
    }

    public boolean isRead() {
        return read;
    }

    public void markRead() {
        this.read = true;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
