package com.recruitflow.common.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.recruitflow.common.outbox.OutboxDispatcher;
import com.recruitflow.common.outbox.OutboxEventPublisher;
import com.recruitflow.common.outbox.OutboxHandler;
import com.recruitflow.common.outbox.OutboxPoller;
import java.util.List;
import java.util.concurrent.Executor;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigureAfter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.jdbc.JdbcTemplateAutoConfiguration;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/**
 * Local-mode event transport + shared async/scheduling for servlet services.
 * Default mode is `local` (DB outbox + in-process @Async handlers, no Kafka/Redis
 * broker needed). The optional `infra` profile sets recruitflow.events.mode=kafka,
 * which removes the outbox beans and lets the @KafkaListener path take over.
 */
@AutoConfiguration
@AutoConfigureAfter(JdbcTemplateAutoConfiguration.class)
@ConditionalOnClass(name = "jakarta.servlet.Filter")
@EnableAsync
@EnableScheduling
public class OutboxAutoConfiguration {

    @Bean(name = "recruitflowTaskExecutor")
    @ConditionalOnMissingBean(name = "recruitflowTaskExecutor")
    public Executor recruitflowTaskExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(4);
        executor.setQueueCapacity(200);
        executor.setThreadNamePrefix("recruitflow-async-");
        executor.initialize();
        return executor;
    }

    @Bean
    @ConditionalOnBean(JdbcTemplate.class)
    @ConditionalOnProperty(name = "recruitflow.events.mode", havingValue = "local", matchIfMissing = true)
    public OutboxEventPublisher outboxEventPublisher(
            JdbcTemplate jdbc, ObjectMapper objectMapper, ApplicationEventPublisher springEvents) {
        return new OutboxEventPublisher(jdbc, objectMapper, springEvents);
    }

    @Bean
    @ConditionalOnBean(JdbcTemplate.class)
    @ConditionalOnProperty(name = "recruitflow.events.mode", havingValue = "local", matchIfMissing = true)
    public OutboxDispatcher outboxDispatcher(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        return new OutboxDispatcher(jdbc, objectMapper);
    }

    @Bean
    @ConditionalOnBean(JdbcTemplate.class)
    @ConditionalOnProperty(name = "recruitflow.events.mode", havingValue = "local", matchIfMissing = true)
    public OutboxPoller outboxPoller(
            JdbcTemplate jdbc, OutboxDispatcher dispatcher, List<OutboxHandler<?>> handlers) {
        return new OutboxPoller(jdbc, dispatcher, handlers);
    }
}
