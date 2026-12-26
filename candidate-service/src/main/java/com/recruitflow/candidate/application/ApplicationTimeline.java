package com.recruitflow.candidate.application;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "candidate_application_timeline")
public class ApplicationTimeline {

    @Id
    private UUID id;

    @Column(name = "application_id", nullable = false)
    private UUID applicationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ApplicationStatus status;

    /**
     * STATUS (status change / applied / withdrawn), VIEWED (first HR open -
     * status holds the application's status at that moment, it is not itself
     * a status), or INFO_REQUESTED. Null on rows written before this column.
     */
    @Column(name = "event_type")
    private String eventType;

    @Column(columnDefinition = "text")
    private String note;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ApplicationTimeline() {
    }

    public ApplicationTimeline(UUID applicationId, ApplicationStatus status, String note) {
        this(applicationId, status, "STATUS", note);
    }

    public ApplicationTimeline(UUID applicationId, ApplicationStatus status, String eventType, String note) {
        this.id = UUID.randomUUID();
        this.applicationId = applicationId;
        this.status = status;
        this.eventType = eventType;
        this.note = note;
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getApplicationId() { return applicationId; }
    public ApplicationStatus getStatus() { return status; }
    public String getEventType() { return eventType; }
    public String getNote() { return note; }
    public Instant getCreatedAt() { return createdAt; }
}
