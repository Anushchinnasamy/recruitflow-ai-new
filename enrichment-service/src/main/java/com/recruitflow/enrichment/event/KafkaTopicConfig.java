package com.recruitflow.enrichment.event;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
@ConditionalOnProperty(name = "recruitflow.events.mode", havingValue = "kafka")
public class KafkaTopicConfig {

    @Bean
    public NewTopic candidateDiscoveredTopic() {
        return TopicBuilder.name(CandidateDiscoveredPublisher.CANDIDATE_DISCOVERED_TOPIC)
            .partitions(1)
            .replicas(1)
            .build();
    }
}
