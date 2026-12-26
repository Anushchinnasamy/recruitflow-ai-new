package com.recruitflow.common.transaction;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Publishing to Kafka inside an @Transactional method races the DB commit: if the
 * transaction rolls back after the send, consumers get an event for data that was never
 * actually persisted (the "dual write" problem). Deferring the Kafka send to
 * AFTER_COMMIT means the event only ever goes out for data a consumer could actually
 * read back if it queried the producing service right now.
 *
 * Extracted here once three services (Candidate, Job, Matching) each needed the same
 * few lines - see CONVENTIONS.md.
 */
public final class AfterCommit {

    private AfterCommit() {
    }

    public static void run(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }
}
