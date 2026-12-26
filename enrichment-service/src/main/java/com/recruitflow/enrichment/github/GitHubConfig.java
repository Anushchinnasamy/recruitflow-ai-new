package com.recruitflow.enrichment.github;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.boot.autoconfigure.web.client.RestClientBuilderConfigurer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class GitHubConfig {

    @Bean
    public RestClient githubRestClient(
        RestClientBuilderConfigurer configurer,
        @Value("${github.base-url}") String baseUrl,
        @Value("${github.connect-timeout-ms}") long connectTimeoutMs,
        @Value("${github.read-timeout-ms}") long readTimeoutMs) {

        ClientHttpRequestFactorySettings settings = ClientHttpRequestFactorySettings.DEFAULTS
            .withConnectTimeout(Duration.ofMillis(connectTimeoutMs))
            .withReadTimeout(Duration.ofMillis(readTimeoutMs));
        ClientHttpRequestFactory requestFactory = ClientHttpRequestFactories.get(settings);

        // Routed through RestClientBuilderConfigurer (not a bare RestClient.builder())
        // so Boot's auto-configured ObservationRegistry is wired in - otherwise these
        // calls are invisible to Zipkin (Phase 9d).
        return configurer.configure(RestClient.builder())
            .baseUrl(baseUrl)
            .requestFactory(requestFactory)
            .defaultHeaders(headers -> {
                // GitHub's API rejects requests with no User-Agent.
                headers.set(HttpHeaders.USER_AGENT, "RecruitFlowAI-EnrichmentService");
                headers.set(HttpHeaders.ACCEPT, "application/vnd.github+json");
            })
            .build();
    }
}
