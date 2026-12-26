package com.recruitflow.ai.provider.ollama;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.boot.autoconfigure.web.client.RestClientBuilderConfigurer;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@ConditionalOnProperty(name = "ai.provider", havingValue = "ollama")
public class OllamaConfig {

    @Bean
    public RestClient ollamaRestClient(
        RestClientBuilderConfigurer configurer,
        @Value("${ollama.base-url}") String baseUrl,
        @Value("${ollama.connect-timeout-ms}") long connectTimeoutMs,
        @Value("${ollama.read-timeout-ms}") long readTimeoutMs) {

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
            .build();
    }
}
