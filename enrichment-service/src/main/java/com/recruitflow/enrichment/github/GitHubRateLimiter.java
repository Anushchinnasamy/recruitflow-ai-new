package com.recruitflow.enrichment.github;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * Fixed-window GitHub search budget. Designed for Redis (shared counter across
 * replicas), implemented locally with an in-memory window counter
 * (recruitflow.cache.mode=local, default) - no Redis needed locally. The
 * optional `infra` profile flips the same code to the Redis counter.
 */
@Component
public class GitHubRateLimiter {

    private static final Logger log = LoggerFactory.getLogger(GitHubRateLimiter.class);
    private static final String KEY_PREFIX = "github-search-rate-limit:";

    private final ObjectProvider<StringRedisTemplate> redis;
    private final int limitPerMinute;
    private final boolean redisMode;
    private final ConcurrentHashMap<Long, AtomicInteger> localWindows = new ConcurrentHashMap<>();

    public GitHubRateLimiter(
            ObjectProvider<StringRedisTemplate> redis,
            @Value("${github.search-rate-limit-per-minute:10}") int limitPerMinute,
            @Value("${recruitflow.cache.mode:local}") String cacheMode) {
        this.redis = redis;
        this.limitPerMinute = limitPerMinute;
        this.redisMode = "redis".equalsIgnoreCase(cacheMode);
    }

    public boolean tryAcquire() {
        long window = System.currentTimeMillis() / 60_000;
        long count;
        if (redisMode) {
            String key = KEY_PREFIX + window;
            Long incremented = redis.getObject().opsForValue().increment(key);
            if (incremented != null && incremented == 1L) {
                redis.getObject().expire(key, Duration.ofSeconds(70));
            }
            count = incremented == null ? Long.MAX_VALUE : incremented;
        } else {
            localWindows.keySet().removeIf(w -> w < window - 1);
            count = localWindows.computeIfAbsent(window, w -> new AtomicInteger()).incrementAndGet();
        }
        boolean allowed = count <= limitPerMinute;
        if (!allowed) {
            log.warn("GitHub search rate limit reached ({}/min) - falling back to mock candidate source", limitPerMinute);
        }
        return allowed;
    }
}
