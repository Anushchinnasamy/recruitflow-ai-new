package com.recruitflow.notification.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration
public class JobServiceConfig {

    @Bean
    public RestClient jobServiceRestClient(
        RestClient.Builder loadBalancedBuilder,
        @Value("${job-service.base-url}") String baseUrl) {
        return loadBalancedBuilder.clone().baseUrl(baseUrl).build();
    }
}
