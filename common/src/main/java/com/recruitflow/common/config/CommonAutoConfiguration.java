package com.recruitflow.common.config;

import com.recruitflow.common.security.JwtService;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

/**
 * Auto-registers JwtService (servlet-free, safe on any classpath - including the
 * reactive API Gateway) in any service that has `common` on its classpath - picked up
 * via META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports,
 * the same mechanism Spring Boot starters use. The servlet-only beans (correlation-id
 * filter, exception handler) live in ServletSupportAutoConfiguration instead - see that
 * class for why they can't share this one.
 */
@AutoConfiguration
public class CommonAutoConfiguration {

    /**
     * Dev-friendly default secret below is long enough for HS256 (32+ bytes) but is
     * exactly the kind of thing that must be overridden via JWT_SECRET before this ever
     * runs anywhere but a solo dev machine - every service that issues or validates
     * tokens must be configured with the SAME value.
     */
    @Bean
    public JwtService jwtService(
        @Value("${jwt.secret:recruitflow-ai-dev-only-secret-change-me-before-any-real-deployment}") String secret,
        @Value("${jwt.expiration-minutes:60}") long expirationMinutes) {
        return new JwtService(secret, Duration.ofMinutes(expirationMinutes));
    }
}
