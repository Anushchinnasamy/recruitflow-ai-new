package com.recruitflow.notification.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration
public class CandidateServiceConfig {

    @Bean
    public RestClient candidateServiceRestClient(
        RestClient.Builder loadBalancedBuilder,
        @Value("${candidate-service.base-url}") String baseUrl) {
        return loadBalancedBuilder.clone().baseUrl(baseUrl).build();
    }
}
