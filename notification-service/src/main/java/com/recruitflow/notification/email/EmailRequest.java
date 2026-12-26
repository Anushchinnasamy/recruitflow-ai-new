package com.recruitflow.notification.email;

import com.recruitflow.notification.NotificationType;
import java.util.Map;
import java.util.UUID;

public record EmailRequest(
    String recipientEmail,
    NotificationType type,
    UUID jobId,
    UUID matchId,
    String subject,
    String templateName,
    Map<String, Object> templateModel,
    UUID applicationId,
    /** In-app notification title/body stored on the Notification row. */
    String title,
    String message
) {
    public EmailRequest(String recipientEmail, NotificationType type, UUID jobId, UUID matchId,
            String subject, String templateName, Map<String, Object> templateModel) {
        this(recipientEmail, type, jobId, matchId, subject, templateName, templateModel,
            null, null, null);
    }
}
