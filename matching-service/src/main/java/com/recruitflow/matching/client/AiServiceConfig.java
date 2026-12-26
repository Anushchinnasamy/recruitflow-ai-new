package com.recruitflow.matching.client;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/** Bean name "aiServiceRestClient" doubles as its @Qualifier at injection points. */
@Configuration
public class AiServiceConfig {

    @Bean
    public RestClient aiServiceRestClient(
        RestClient.Builder loadBalancedBuilder,
        @Value("${ai-service.base-url}") String baseUrl,
        @Value("${ai-service.connect-timeout-ms}") long connectTimeoutMs,
        @Value("${ai-service.read-timeout-ms}") long readTimeoutMs) {

        ClientHttpRequestFactorySettings settings = ClientHttpRequestFactorySettings.DEFAULTS
            .withConnectTimeout(Duration.ofMillis(connectTimeoutMs))
            .withReadTimeout(Duration.ofMillis(readTimeoutMs));
        ClientHttpRequestFactory requestFactory = ClientHttpRequestFactories.get(settings);

        return loadBalancedBuilder.clone()
            .baseUrl(baseUrl)
            .requestFactory(requestFactory)
            .build();
    }
}
