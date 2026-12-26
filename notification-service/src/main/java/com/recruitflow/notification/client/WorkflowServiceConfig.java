package com.recruitflow.notification.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration
public class WorkflowServiceConfig {

    @Bean
    public RestClient workflowServiceRestClient(
        RestClient.Builder loadBalancedBuilder,
        @Value("${workflow-service.base-url}") String baseUrl) {
        return loadBalancedBuilder.clone().baseUrl(baseUrl).build();
    }
}
