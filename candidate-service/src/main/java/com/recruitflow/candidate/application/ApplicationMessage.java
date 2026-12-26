package com.recruitflow.candidate.application;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * One message in the per-application HR &lt;-&gt; candidate thread. Owned by
 * candidate-service because it owns the application. candidateEmail is
 * denormalised so a candidate's total unread count is one indexed query.
 * readAt is when the *recipient side* read it (HR side = HR/ADMIN senders,
 * candidate side = CANDIDATE sender); null = unread for the recipient.
 */
@Entity
@Table(name = "candidate_application_messages", indexes = {
    @Index(name = "idx_app_msg_application", columnList = "application_id,created_at"),
    @Index(name = "idx_app_msg_candidate_unread", columnList = "candidate_email,read_at")
})
public class ApplicationMessage {

    public static final String KIND_MESSAGE = "MESSAGE";
    public static final String KIND_INFO_REQUEST = "INFO_REQUEST";

    @Id
    private UUID id;

    @Column(name = "application_id", nullable = false)
    private UUID applicationId;

    @Column(name = "candidate_email", nullable = false)
    private String candidateEmail;

    /** HR, ADMIN or CANDIDATE (the sender's actual role). */
    @Column(name = "sender_role", nullable = false)
    private String senderRole;

    @Column(name = "sender_email", nullable = false)
    private String senderEmail;

    @Column(name = "sender_name")
    private String senderName;

    /** MESSAGE or INFO_REQUEST (HR "request more information"). */
    @Column(nullable = false)
    private String kind;

    @Column(nullable = false, columnDefinition = "text")
    private String body;

    @Column(name = "read_at")
    private Instant readAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ApplicationMessage() {
    }

    public ApplicationMessage(UUID applicationId, String candidateEmail, String senderRole,
            String senderEmail, String senderName, String kind, String body) {
        this.id = UUID.randomUUID();
        this.applicationId = applicationId;
        this.candidateEmail = candidateEmail;
        this.senderRole = senderRole;
        this.senderEmail = senderEmail;
        this.senderName = senderName;
        this.kind = kind != null ? kind : KIND_MESSAGE;
        this.body = body;
        this.createdAt = Instant.now();
    }

    public void markRead() {
        if (this.readAt == null) {
            this.readAt = Instant.now();
        }
    }

    public UUID getId() { return id; }
    public UUID getApplicationId() { return applicationId; }
    public String getCandidateEmail() { return candidateEmail; }
    public String getSenderRole() { return senderRole; }
    public String getSenderEmail() { return senderEmail; }
    public String getSenderName() { return senderName; }
    public String getKind() { return kind; }
    public String getBody() { return body; }
    public Instant getReadAt() { return readAt; }
    public Instant getCreatedAt() { return createdAt; }
}
