package com.recruitflow.gateway.security;

import com.recruitflow.common.security.JwtClaims;
import com.recruitflow.common.security.JwtService;
import io.jsonwebtoken.JwtException;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

/**
 * Edge JWT check (Phase 9c): rejects a missing/invalid/expired token before the request
 * is ever proxied to a service, instead of every downstream service discovering that on
 * its own dime. Deliberately NOT the only check: Job/Workflow/Notification keep their own
 * @PreAuthorize role rules (see the Phase 7a addendum) as defense-in-depth, and the
 * gateway forwards the original Authorization header unchanged so those still work
 * exactly as before. This filter only proves "some valid RecruitFlow user is asking" and
 * surfaces who via X-User-Id/X-User-Email/X-User-Role, on the theory that every route
 * behind the gateway needs an authenticated user except login itself.
 */
@Component
public class JwtAuthGlobalFilter implements GlobalFilter, Ordered {

    private final JwtService jwtService;

    public JwtAuthGlobalFilter(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();

        if (isPublic(request)) {
            // Strip any caller-supplied identity headers on public routes so they
            // can never be mistaken for gateway-verified identity downstream.
            ServerHttpRequest stripped = request.mutate().headers(h -> {
                h.remove("X-User-Id");
                h.remove("X-User-Email");
                h.remove("X-User-Role");
                h.remove("X-User-Name");
            }).build();
            return chain.filter(exchange.mutate().request(stripped).build());
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return unauthorized(exchange, "Missing bearer token");
        }

        try {
            JwtClaims claims = jwtService.parseToken(authHeader.substring("Bearer ".length()));
            if (!isRoleAllowed(request, claims.role().name())) {
                return forbidden(exchange, "Insufficient permissions for this action");
            }
            var mutated = request.mutate()
                .header("X-User-Id", claims.userId().toString())
                .header("X-User-Email", claims.email())
                .header("X-User-Role", claims.role().name());
            if (claims.name() != null && !claims.name().isBlank()) {
                mutated.header("X-User-Name", claims.name());
            }
            ServerHttpRequest mutatedRequest = mutated.build();
            return chain.filter(exchange.mutate().request(mutatedRequest).build());
        } catch (JwtException e) {
            return unauthorized(exchange, "Invalid or expired token");
        }
    }

    private boolean isPublic(ServerHttpRequest request) {
        String path = request.getURI().getPath();
        if (HttpMethod.OPTIONS.equals(request.getMethod())) {
            return true;
        }
        if (HttpMethod.POST.equals(request.getMethod())
                && ("/auth/login".equals(path) || "/auth/candidate/register".equals(path))) {
            return true;
        }
        // Public careers portal: browsing open (READY) jobs needs no account.
        return HttpMethod.GET.equals(request.getMethod())
            && ("/careers/jobs".equals(path) || path.startsWith("/careers/jobs/"));
    }

    /**
     * Role gate at the edge (services re-check independently):
     * /candidate/** is CANDIDATE-only, /applications/** is HR/ADMIN (incl.
     * detail/viewed/messages/request-info), a CANDIDATE token may also reach
     * its own in-app inbox /notifications/mine/**, and service-to-service
     * /internal/ endpoints are never reachable through the gateway.
     */
    private boolean isRoleAllowed(ServerHttpRequest request, String role) {
        String path = request.getURI().getPath();
        if (path.startsWith("/applications/internal/")
                || path.startsWith("/notifications/internal/")
                || path.startsWith("/internal/")) {
            return false;
        }
        if (path.matches("/jobs/[^/]+/invitations(/.*)?")) {
            return "HR".equals(role) || "ADMIN".equals(role);
        }
        boolean candidateArea = "/candidate".equals(path) || path.startsWith("/candidate/");
        if (candidateArea) {
            return "CANDIDATE".equals(role);
        }
        if ("/applications".equals(path) || path.startsWith("/applications/")) {
            return "HR".equals(role) || "ADMIN".equals(role);
        }
        if ("CANDIDATE".equals(role)) {
            return path.startsWith("/careers/") || path.startsWith("/auth/")
                || "/notifications/mine".equals(path) || path.startsWith("/notifications/mine/");
        }
        return true;
    }

    private Mono<Void> forbidden(ServerWebExchange exchange, String message) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(HttpStatus.FORBIDDEN);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = """
            {"status":403,"error":"Forbidden","message":"%s"}""".formatted(message);
        DataBuffer buffer = response.bufferFactory().wrap(body.getBytes());
        return response.writeWith(Mono.just(buffer));
    }

    private Mono<Void> unauthorized(ServerWebExchange exchange, String message) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(HttpStatus.UNAUTHORIZED);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = """
            {"status":401,"error":"Unauthorized","message":"%s"}""".formatted(message);
        DataBuffer buffer = response.bufferFactory().wrap(body.getBytes());
        return response.writeWith(Mono.just(buffer));
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 10;
    }
}
