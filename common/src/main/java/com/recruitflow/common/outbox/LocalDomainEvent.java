package com.recruitflow.common.outbox;

/** In-process Spring event published alongside every local outbox write. */
public record LocalDomainEvent(String topic, String key, Object payload) {
}
