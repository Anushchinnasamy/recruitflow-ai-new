package com.recruitflow.gateway.ratelimit;

import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

/**
 * Gateway token bucket. Designed for Redis (atomic Lua check-and-decrement
 * across gateway replicas via RequestRateLimiter), implemented locally with a
 * per-instance in-memory bucket - the live/local runtime does not use Redis.
 * Active only in local cache mode; the `infra` profile disables this filter
 * and enables the Redis RequestRateLimiter default-filter instead.
 */
@Component
public class InMemoryRateLimitGlobalFilter implements GlobalFilter, Ordered {

    private final boolean enabled;
    private final double replenishPerSecond;
    private final double burstCapacity;
    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();

    public InMemoryRateLimitGlobalFilter(
            @Value("${recruitflow.cache.mode:local}") String cacheMode,
            @Value("${recruitflow.rate-limit.replenish-per-second:20}") double replenishPerSecond,
            @Value("${recruitflow.rate-limit.burst-capacity:40}") double burstCapacity) {
        this.enabled = !"redis".equalsIgnoreCase(cacheMode);
        this.replenishPerSecond = replenishPerSecond;
        this.burstCapacity = burstCapacity;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        if (!enabled) {
            return chain.filter(exchange);
        }
        String key = exchange.getRequest().getRemoteAddress() == null
            ? "unknown"
            : exchange.getRequest().getRemoteAddress().getAddress().getHostAddress();
        Bucket bucket = buckets.computeIfAbsent(key, k -> new Bucket(burstCapacity));
        if (bucket.tryConsume(replenishPerSecond, burstCapacity)) {
            return chain.filter(exchange);
        }
        var response = exchange.getResponse();
        response.setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        DataBuffer buffer = response.bufferFactory()
            .wrap("{\"status\":429,\"error\":\"Too Many Requests\"}".getBytes());
        return response.writeWith(Mono.just(buffer));
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 5;
    }

    private static final class Bucket {
        private double tokens;
        private long lastRefillNanos;

        Bucket(double initialTokens) {
            this.tokens = initialTokens;
            this.lastRefillNanos = System.nanoTime();
        }

        synchronized boolean tryConsume(double replenishPerSecond, double capacity) {
            long now = System.nanoTime();
            double elapsedSeconds = (now - lastRefillNanos) / 1_000_000_000.0;
            tokens = Math.min(capacity, tokens + elapsedSeconds * replenishPerSecond);
            lastRefillNanos = now;
            if (tokens >= 1.0) {
                tokens -= 1.0;
                return true;
            }
            return false;
        }
    }
}
