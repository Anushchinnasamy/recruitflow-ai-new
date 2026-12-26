package com.recruitflow.common.security;

import java.util.UUID;

/** name may be null for tokens issued before the name claim existed. */
public record JwtClaims(UUID userId, String email, Role role, String name) {
}
