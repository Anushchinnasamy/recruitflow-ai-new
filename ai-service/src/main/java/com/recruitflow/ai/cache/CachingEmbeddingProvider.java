package com.recruitflow.ai.cache;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.recruitflow.ai.provider.EmbeddingProvider;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Primary;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * Embedding cache-aside decorator. Designed for Redis, implemented locally with
 * an in-memory Caffeine cache (recruitflow.cache.mode=local, the default) - the
 * live/local runtime does not use Redis. The optional `infra` profile sets
 * recruitflow.cache.mode=redis and the same code path uses StringRedisTemplate.
 */
@Primary
@Component
public class CachingEmbeddingProvider implements EmbeddingProvider {

    private static final Logger log = LoggerFactory.getLogger(CachingEmbeddingProvider.class);
    private static final String KEY_PREFIX = "embedding:";

    private final EmbeddingProvider delegate;
    private final ObjectProvider<StringRedisTemplate> redis;
    private final ObjectMapper objectMapper;
    private final Duration ttl;
    private final boolean redisMode;
    private final Cache<String, float[]> localCache;

    public CachingEmbeddingProvider(
            @Qualifier("delegateEmbeddingProvider") EmbeddingProvider delegate,
            ObjectProvider<StringRedisTemplate> redis,
            ObjectMapper objectMapper,
            @Value("${ai.embedding-cache.ttl-hours:720}") long ttlHours,
            @Value("${recruitflow.cache.mode:local}") String cacheMode) {
        this.delegate = delegate;
        this.redis = redis;
        this.objectMapper = objectMapper;
        this.ttl = Duration.ofHours(ttlHours);
        this.redisMode = "redis".equalsIgnoreCase(cacheMode);
        this.localCache = Caffeine.newBuilder()
            .maximumSize(10_000)
            .expireAfterWrite(ttl)
            .build();
        log.info("embedding cache mode={} (local=Caffeine in-memory, no Redis needed)", cacheMode);
    }

    @Override
    public float[] embed(String text) {
        String key = KEY_PREFIX + sha256(text);
        long start = System.currentTimeMillis();

        if (redisMode) {
            String cached = redis.getObject().opsForValue().get(key);
            if (cached != null) {
                log.info("embedding cache HIT (redis) tookMs={}", System.currentTimeMillis() - start);
                return deserialize(cached);
            }
            float[] vector = delegate.embed(text);
            redis.getObject().opsForValue().set(key, serialize(vector), ttl);
            log.info("embedding cache MISS (redis) tookMs={}", System.currentTimeMillis() - start);
            return vector;
        }

        float[] cached = localCache.getIfPresent(key);
        if (cached != null) {
            log.info("embedding cache HIT (caffeine) tookMs={}", System.currentTimeMillis() - start);
            return cached;
        }
        float[] vector = delegate.embed(text);
        localCache.put(key, vector);
        log.info("embedding cache MISS (caffeine) tookMs={}", System.currentTimeMillis() - start);
        return vector;
    }

    private String serialize(float[] vector) {
        try {
            return objectMapper.writeValueAsString(vector);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize embedding for caching", e);
        }
    }

    private float[] deserialize(String json) {
        try {
            return objectMapper.readValue(json, float[].class);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize cached embedding", e);
        }
    }

    private String sha256(String text) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
