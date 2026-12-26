package com.recruitflow.workflow.client;

import org.springframework.boot.autoconfigure.web.client.RestClientBuilderConfigurer;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

/**
 * Base builder the per-target *Config classes clone() and customize (base URL, timeouts).
 * @LoadBalanced makes Spring Cloud LoadBalancer resolve a base URL like "http://matching-service"
 * against Eureka instead of DNS - the base URL segment IS the target's spring.application.name.
 * Routing the builder through RestClientBuilderConfigurer (rather than a bare
 * RestClient.builder()) is what wires in Boot's auto-configured ObservationRegistry -
 * without it these calls are invisible to Zipkin (Phase 9d) even though Kafka and the
 * gateway's WebClient hops trace correctly for free.
 */
@Configuration
public class LoadBalancerConfig {

    /** Local default: base-urls are direct http://localhost:<port> - no LB lookup. */
    @Bean
    @ConditionalOnProperty(name = "recruitflow.discovery.mode", havingValue = "local", matchIfMissing = true)
    public RestClient.Builder loadBalancedRestClientBuilder(RestClientBuilderConfigurer configurer) {
        return configurer.configure(RestClient.builder());
    }

    /** Optional `infra` profile: base-urls are Eureka service names, resolved via LB. */
    @Bean
    @LoadBalanced
    @ConditionalOnProperty(name = "recruitflow.discovery.mode", havingValue = "eureka")
    public RestClient.Builder eurekaLoadBalancedRestClientBuilder(RestClientBuilderConfigurer configurer) {
        return configurer.configure(RestClient.builder());
    }
}
