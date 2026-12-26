package com.recruitflow.notification.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.Map;
import java.util.UUID;

/** Tolerant of extra fields Job Service returns - only what email templates and the reject-toggle rule need. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record JobSummary(UUID id, Map<String, Object> structured, boolean sendRejectionEmails) {

    public String title() {
        Object title = structured != null ? structured.get("title") : null;
        return title != null ? title.toString() : "the role";
    }
}
