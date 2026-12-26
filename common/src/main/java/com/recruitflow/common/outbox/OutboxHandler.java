package com.recruitflow.common.outbox;

import java.util.function.Consumer;

/**
 * One local-mode subscription: "consumer X handles topic Y with this in-process
 * handler". The same handler method is the @KafkaListener method used under the
 * optional `infra` profile - only the transport changes, never the business logic.
 */
public record OutboxHandler<T>(String consumer, String topic, Class<T> eventType, Consumer<T> handler) {

    public static <T> OutboxHandler<T> of(String consumer, String topic, Class<T> type, Consumer<T> handler) {
        return new OutboxHandler<>(consumer, topic, type, handler);
    }

    @SuppressWarnings("unchecked")
    void dispatch(Object event) {
        handler.accept((T) event);
    }
}
