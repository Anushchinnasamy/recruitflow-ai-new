package com.recruitflow.candidate;

import static org.assertj.core.api.Assertions.assertThat;

import com.recruitflow.candidate.web.CandidateResponse;
import com.recruitflow.candidate.web.CreateCandidateRequest;
import com.recruitflow.common.events.CandidateCreatedEvent;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.config.KafkaListenerEndpointRegistry;
import org.springframework.kafka.listener.MessageListenerContainer;
import org.springframework.kafka.test.EmbeddedKafkaBroker;
import org.springframework.kafka.test.context.EmbeddedKafka;
import org.springframework.kafka.test.utils.ContainerTestUtils;
import org.springframework.test.context.TestPropertySource;

/**
 * Verifies the real end-to-end contract: creating a candidate through the service layer
 * actually lands a candidate.created event on the topic, only after the DB transaction
 * commits (see CandidateService.afterCommit). Uses an in-process embedded broker rather
 * than the real Kafka instance, so this runs in isolation from local dev state.
 */
@SpringBootTest
@EmbeddedKafka(partitions = 1, topics = {"candidate.created", "candidate.updated"})
@TestPropertySource(properties = {
    "spring.kafka.bootstrap-servers=${spring.embedded.kafka.brokers}",
    // Main app config only ever set producer.* - it has no business consumer yet in
    // Phase 2 (Matching Service is the real consumer, arriving Phase 3). This test's
    // own @KafkaListener needs its own deserializer config to read back what it sent.
    "spring.kafka.consumer.key-deserializer=org.apache.kafka.common.serialization.StringDeserializer",
    "spring.kafka.consumer.value-deserializer=org.springframework.kafka.support.serializer.JsonDeserializer",
    "spring.kafka.consumer.auto-offset-reset=earliest",
    "spring.kafka.consumer.properties.spring.json.trusted.packages=com.recruitflow.common.events"
})
class CandidateServiceIntegrationTest {

    private static final String TEST_EXTERNAL_REF = "it-001";

    @Autowired
    private CandidateService candidateService;

    @Autowired
    private CandidateRepository candidateRepository;

    @Autowired
    private TestConsumer testConsumer;

    @Autowired
    private KafkaListenerEndpointRegistry registry;

    @Autowired
    private EmbeddedKafkaBroker embeddedKafkaBroker;

    @BeforeEach
    void setUp() {
        // Without this, the test @KafkaListener's consumer group may still be mid
        // partition-assignment (the NOT_COORDINATOR retries you'll see in the logs)
        // when create() publishes - the message would be sent before the listener is
        // actually subscribed and never delivered under the default "latest" reset.
        for (MessageListenerContainer container : registry.getListenerContainers()) {
            ContainerTestUtils.waitForAssignment(container, embeddedKafkaBroker.getPartitionsPerTopic());
        }
        cleanUpTestCandidate();
    }

    @AfterEach
    void tearDown() {
        // This runs against the real local Postgres (no test DB isolation set up yet),
        // so a leftover row from a prior failed run would collide with the dedup
        // constraint on the next run - clean up explicitly rather than assuming a
        // fresh DB every time.
        cleanUpTestCandidate();
    }

    private void cleanUpTestCandidate() {
        candidateRepository.findBySourceAndExternalRef(CandidateSource.INTERNAL, TEST_EXTERNAL_REF)
            .ifPresent(candidateRepository::delete);
    }

    @Test
    void createPublishesCandidateCreatedEventAfterCommit() throws Exception {
        CreateCandidateRequest request = new CreateCandidateRequest(
            "Test Candidate", "test.candidate@example.test", CandidateSource.INTERNAL, TEST_EXTERNAL_REF,
            Map.of("skills", java.util.List.of("Java", "Kafka"), "years_exp", 5));

        CandidateResponse created = candidateService.create(request);

        CandidateCreatedEvent event = testConsumer.received.poll(15, TimeUnit.SECONDS);
        assertThat(event).isNotNull();
        assertThat(event.candidateId()).isEqualTo(created.id().toString());
    }

    @org.springframework.boot.test.context.TestConfiguration
    static class TestConsumerConfig {
        @org.springframework.context.annotation.Bean
        TestConsumer testConsumer() {
            return new TestConsumer();
        }
    }

    static class TestConsumer {
        final BlockingQueue<CandidateCreatedEvent> received = new LinkedBlockingQueue<>();

        @KafkaListener(topics = "candidate.created", groupId = "test-group")
        void listen(CandidateCreatedEvent event) {
            received.add(event);
        }
    }
}
