package com.recruitflow.candidate.portal;

import com.recruitflow.common.exception.UnauthorizedException;
import com.recruitflow.common.security.JwtClaims;
import com.recruitflow.common.security.JwtService;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * Candidate/HR identity for the portal endpoints. The gateway validates the JWT and
 * forwards X-User-Id/X-User-Email/X-User-Role(/X-User-Name); when candidate-service is
 * called directly the Authorization bearer token is parsed here instead. A present
 * Authorization header always wins (it is verified), headers are the fallback.
 */
@Component
public class IdentityResolver {

    private final JwtService jwtService;

    public IdentityResolver(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    public PortalIdentity require(HttpServletRequest request, String... allowedRoles) {
        PortalIdentity identity = resolve(request);
        if (!Set.of(allowedRoles).contains(identity.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "Insufficient permissions for this action");
        }
        return identity;
    }

    private PortalIdentity resolve(HttpServletRequest request) {
        String auth = request.getHeader("Authorization");
        if (auth != null && auth.startsWith("Bearer ")) {
            try {
                JwtClaims claims = jwtService.parseToken(auth.substring(7));
                return new PortalIdentity(claims.userId(),
                    claims.email().trim().toLowerCase(Locale.ROOT),
                    claims.role().name(), claims.name());
            } catch (JwtException | IllegalArgumentException e) {
                throw new UnauthorizedException("Invalid or expired token");
            }
        }
        String email = request.getHeader("X-User-Email");
        String role = request.getHeader("X-User-Role");
        if (email != null && !email.isBlank() && role != null && !role.isBlank()) {
            UUID userId = null;
            String idHeader = request.getHeader("X-User-Id");
            try {
                userId = idHeader != null ? UUID.fromString(idHeader) : null;
            } catch (IllegalArgumentException ignored) {
                // email is the portal key; a malformed id header is not fatal
            }
            return new PortalIdentity(userId, email.trim().toLowerCase(Locale.ROOT),
                role.trim().toUpperCase(Locale.ROOT), request.getHeader("X-User-Name"));
        }
        throw new UnauthorizedException("Authentication required");
    }
}
