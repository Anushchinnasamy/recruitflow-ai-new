package com.recruitflow.candidate.event;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

/**
 * Declared explicitly rather than relying on the broker's auto.create.topics.enable
 * default - single partition is enough for one local broker with no consumers yet;
 * revisit partition count if/when parallel consumption across partitions matters.
 */
@Configuration
@ConditionalOnProperty(name = "recruitflow.events.mode", havingValue = "kafka")
public class KafkaTopicConfig {

    @Bean
    public NewTopic candidateCreatedTopic() {
        return TopicBuilder.name(CandidateEventPublisher.CANDIDATE_CREATED_TOPIC)
            .partitions(1)
            .replicas(1)
            .build();
    }

    @Bean
    public NewTopic candidateUpdatedTopic() {
        return TopicBuilder.name(CandidateEventPublisher.CANDIDATE_UPDATED_TOPIC)
            .partitions(1)
            .replicas(1)
            .build();
    }
}
