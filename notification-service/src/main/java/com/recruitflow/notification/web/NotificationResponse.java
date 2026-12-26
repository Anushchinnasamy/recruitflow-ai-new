package com.recruitflow.notification.web;

import com.recruitflow.notification.Notification;
import com.recruitflow.notification.NotificationStatus;
import com.recruitflow.notification.NotificationType;
import java.time.Instant;
import java.util.UUID;

public record NotificationResponse(
    UUID id,
    String recipientEmail,
    NotificationType type,
    NotificationStatus status,
    UUID relatedJobId,
    UUID relatedMatchId,
    UUID relatedApplicationId,
    int attempts,
    Instant sentAt,
    Instant createdAt,
    boolean read,
    String title,
    String message
) {

    public static NotificationResponse from(Notification notification) {
        return new NotificationResponse(
            notification.getId(),
            notification.getRecipientEmail(),
            notification.getType(),
            notification.getStatus(),
            notification.getRelatedJobId(),
            notification.getRelatedMatchId(),
            notification.getRelatedApplicationId(),
            notification.getAttempts(),
            notification.getSentAt(),
            notification.getCreatedAt(),
            notification.isRead(),
            titleFor(notification),
            messageFor(notification)
        );
    }

    private static String titleFor(Notification n) {
        if (n.getTitle() != null && !n.getTitle().isBlank()) {
            return n.getTitle();
        }
        return switch (n.getType()) {
            case HR_SHORTLIST_READY -> "Shortlist ready";
            case ENRICHMENT_APPROVAL_REQUESTED -> "Approval requested";
            case HR_APPLICATION_RECEIVED -> "New application received";
            case SHORTLISTED -> "Candidate shortlisted";
            case REJECTED -> "Candidate rejected";
            case INFO_REQUESTED -> "More info requested";
            case APPLICATION_MESSAGE -> "New message from HR";
            case HR_APPLICATION_MESSAGE -> "New candidate message";
            case JOB_INVITATION -> "You're invited to apply";
        };
    }

    private static String messageFor(Notification n) {
        if (n.getMessage() != null && !n.getMessage().isBlank()) {
            return n.getMessage();
        }
        return titleFor(n) + " for " + n.getRecipientEmail();
    }
}
