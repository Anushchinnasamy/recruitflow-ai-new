package com.recruitflow.notification.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Just enough of Workflow Service's UserResponse to build a recipient list - role isn't even used yet (both ADMIN and HR get shortlist-ready mail), kept for when that needs to differ. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record HrUserSummary(String name, String email, String role) {
}
