package com.recruitflow.matching.event;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
@ConditionalOnProperty(name = "recruitflow.events.mode", havingValue = "kafka")
public class KafkaTopicConfig {

    @Bean
    public NewTopic enrichmentApprovalRequestedTopic() {
        return TopicBuilder.name(MatchingEventPublisher.ENRICHMENT_APPROVAL_REQUESTED_TOPIC)
            .partitions(1)
            .replicas(1)
            .build();
    }

    @Bean
    public NewTopic enrichmentRequestedTopic() {
        return TopicBuilder.name(MatchingEventPublisher.ENRICHMENT_REQUESTED_TOPIC)
            .partitions(1)
            .replicas(1)
            .build();
    }

    @Bean
    public NewTopic matchingCompletedTopic() {
        return TopicBuilder.name(MatchingEventPublisher.MATCHING_COMPLETED_TOPIC)
            .partitions(1)
            .replicas(1)
            .build();
    }

    @Bean
    public NewTopic rankingFailedTopic() {
        return TopicBuilder.name(MatchingEventPublisher.RANKING_FAILED_TOPIC)
            .partitions(1)
            .replicas(1)
            .build();
    }
}
