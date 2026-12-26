package com.recruitflow.gateway.filter;

import java.util.UUID;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

/**
 * The single entry point (Phase 9c) now owns generating X-Correlation-Id when a request
 * arrives from outside, instead of every service minting its own on first contact - see
 * common's CorrelationIdFilter for the REST-only, per-service half of this story that
 * predates the gateway. Not reusing that class directly: it's an OncePerRequestFilter
 * (servlet-only), and this module is deliberately servlet-free (see pom.xml) so Spring
 * Cloud Gateway's reactive stack isn't fighting an MVC one on the same port.
 */
@Component
public class CorrelationIdGlobalFilter implements GlobalFilter, Ordered {

    public static final String HEADER_NAME = "X-Correlation-Id";

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String correlationId = request.getHeaders().getFirst(HEADER_NAME);
        if (correlationId == null || correlationId.isBlank()) {
            correlationId = UUID.randomUUID().toString();
        }

        String finalCorrelationId = correlationId;
        ServerHttpRequest mutatedRequest = request.mutate()
            .header(HEADER_NAME, finalCorrelationId)
            .build();

        ServerHttpResponse response = exchange.getResponse();
        response.getHeaders().set(HEADER_NAME, finalCorrelationId);

        return chain.filter(exchange.mutate().request(mutatedRequest).build());
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }
}
