package com.recruitflow.matching.event;

import org.springframework.context.annotation.Bean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.listener.CommonErrorHandler;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

/**
 * Boot auto-wires a single CommonErrorHandler bean into its auto-configured
 * ConcurrentKafkaListenerContainerFactory - this replaces the implicit default (which
 * has this exact same FixedBackOff(0, 9) retry timing, per the ERROR logs that showed
 * it live) with one that also runs RankingFailureRecoverer once retries are exhausted,
 * instead of just logging and dropping the record.
 */
@Configuration
@ConditionalOnProperty(name = "recruitflow.events.mode", havingValue = "kafka")
public class KafkaErrorHandlingConfig {

    @Bean
    public CommonErrorHandler kafkaErrorHandler(RankingFailureRecoverer recoverer) {
        return new DefaultErrorHandler(recoverer, new FixedBackOff(0L, 9L));
    }
}
