package com.recruitflow.candidate.application;

import java.time.Instant;
import java.util.UUID;

public final class MessageDtos {

    private MessageDtos() {
    }

    /**
     * Send-message / request-info body. Accepts body, message, note or hrNotes
     * (the last matches workflow-service's DecisionRequest) - first non-blank wins.
     */
    public record SendMessageRequest(String body, String message, String note, String hrNotes) {

        public String resolvedBody() {
            for (String value : new String[] {body, message, note, hrNotes}) {
                if (value != null && !value.isBlank()) {
                    return value.trim();
                }
            }
            return null;
        }
    }

    /**
     * notificationDispatched is only meaningful on the send response: true when
     * notification-service accepted the in-app/email notification, false when it
     * was unreachable (the message itself is still saved). Null on list reads.
     * Email delivery outcome itself lives in notification-service's log
     * (SENT / LOGGED in log-only mail mode / FAILED).
     */
    public record MessageResponse(
        UUID id,
        UUID applicationId,
        String senderRole,
        String senderEmail,
        String senderName,
        String kind,
        String body,
        boolean read,
        Instant readAt,
        Instant createdAt,
        Boolean notificationDispatched
    ) {
        public static MessageResponse from(ApplicationMessage m) {
            return from(m, null);
        }

        public static MessageResponse from(ApplicationMessage m, Boolean notificationDispatched) {
            return new MessageResponse(m.getId(), m.getApplicationId(), m.getSenderRole(),
                m.getSenderEmail(), m.getSenderName(), m.getKind(), m.getBody(),
                m.getReadAt() != null, m.getReadAt(), m.getCreatedAt(), notificationDispatched);
        }
    }

    public record UnreadCountResponse(long unreadCount) {
    }

    public record MarkReadResponse(UUID applicationId, int markedRead, long unreadCount) {
    }
}
