package com.recruitflow.common.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import javax.crypto.SecretKey;

/**
 * Pure token encode/decode - no Spring Security types, deliberately (see common's
 * pom.xml comment on why spring-security-* itself doesn't live here). Workflow Service
 * is the only *issuer* (Phase 7a: auth folds into Workflow, not its own microservice),
 * but any service that needs to enforce a role check (Job Service's POST /jobs) needs
 * to *validate* the same tokens - hence this being shared, not Workflow-only.
 *
 * Symmetric secret (HS256), configured identically via the same env var in every
 * service that issues or validates tokens - the pragmatic pre-gateway choice. Once an
 * API Gateway centralizes auth (Phase 9c), validation collapses to one place and this
 * sharing requirement goes away.
 */
public class JwtService {

    private final SecretKey signingKey;
    private final Duration expiration;

    public JwtService(String secret, Duration expiration) {
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expiration = expiration;
    }

    public String generateToken(UUID userId, String email, Role role) {
        return generateToken(userId, email, role, null);
    }

    public String generateToken(UUID userId, String email, Role role, String name) {
        Instant now = Instant.now();
        var builder = Jwts.builder()
            .subject(email)
            .claim("userId", userId.toString())
            .claim("role", role.name());
        if (name != null && !name.isBlank()) {
            builder.claim("name", name);
        }
        return builder
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(expiration)))
            .signWith(signingKey)
            .compact();
    }

    /** @throws JwtException if the token is malformed, expired, or has an invalid signature - callers turn this into a 401. */
    public JwtClaims parseToken(String token) {
        Claims claims = Jwts.parser()
            .verifyWith(signingKey)
            .build()
            .parseSignedClaims(token)
            .getPayload();

        return new JwtClaims(
            UUID.fromString(claims.get("userId", String.class)),
            claims.getSubject(),
            Role.valueOf(claims.get("role", String.class)),
            claims.get("name", String.class)
        );
    }
}
