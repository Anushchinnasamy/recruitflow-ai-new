package com.recruitflow.candidate.portal;

import java.util.UUID;

/** Who is calling the portal/HR application APIs, resolved from gateway headers or JWT. */
public record PortalIdentity(UUID userId, String email, String role, String name) {
}
