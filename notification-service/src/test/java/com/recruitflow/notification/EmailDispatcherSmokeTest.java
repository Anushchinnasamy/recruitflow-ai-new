package com.recruitflow.notification;

import static org.assertj.core.api.Assertions.assertThat;

import com.recruitflow.notification.email.EmailDispatcher;
import com.recruitflow.notification.email.EmailRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;

/**
 * Real-infra smoke test (Postgres up, Kafka/other services deliberately not required)
 * for Phase 8's DoD: notifications get recorded, and a failed send is visible (FAILED
 * row with attempts), not silently dropped. spring.mail.host/port point at an
 * unreachable local port so the retry loop fails fast and deterministically instead of
 * timing out against a real (unconfigured) Mailtrap sandbox.
 */
@SpringBootTest
@TestPropertySource(properties = {
    "spring.mail.host=localhost",
    "spring.mail.port=1",
    "notification.max-attempts=2",
    "notification.retry-backoff-ms=100"
})
class EmailDispatcherSmokeTest {

    @Autowired
    private EmailDispatcher emailDispatcher;

    @Autowired
    private NotificationRepository notificationRepository;

    @Test
    void simulatedNotificationIsRecordedImmediately() {
        UUID jobId = UUID.randomUUID();
        UUID matchId = UUID.randomUUID();
        EmailRequest request = new EmailRequest(
            "github-sourced@example.com", NotificationType.SHORTLISTED, jobId, matchId,
            "You've been shortlisted for Backend Engineer", "shortlisted",
            Map.of("candidateName", "Ada Lovelace", "jobTitle", "Backend Engineer"));

        emailDispatcher.recordSimulated(request);

        Notification saved = notificationRepository.findAll().stream()
            .filter(n -> n.getRelatedJobId().equals(jobId))
            .findFirst()
            .orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(NotificationStatus.SIMULATED);
        assertThat(saved.getAttempts()).isZero();
        assertThat(saved.getSentAt()).isNull();
    }

    @Test
    void realSendAgainstUnreachableSmtpRetriesThenRecordsFailure() {
        UUID jobId = UUID.randomUUID();
        UUID matchId = UUID.randomUUID();
        EmailRequest request = new EmailRequest(
            "internal-candidate@example.com", NotificationType.SHORTLISTED, jobId, matchId,
            "You've been shortlisted for Backend Engineer", "shortlisted",
            Map.of("candidateName", "Grace Hopper", "jobTitle", "Backend Engineer"));

        emailDispatcher.sendReal(request);

        Notification saved = awaitNotificationFor(jobId, Duration.ofSeconds(15));
        assertThat(saved.getStatus()).isEqualTo(NotificationStatus.FAILED);
        assertThat(saved.getAttempts()).isEqualTo(2);
        assertThat(saved.getSentAt()).isNull();
    }

    private Notification awaitNotificationFor(UUID jobId, Duration timeout) {
        Instant deadline = Instant.now().plus(timeout);
        while (Instant.now().isBefore(deadline)) {
            var match = notificationRepository.findAll().stream()
                .filter(n -> n.getRelatedJobId().equals(jobId))
                .findFirst();
            if (match.isPresent()) {
                return match.get();
            }
            try {
                Thread.sleep(200);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new RuntimeException(e);
            }
        }
        throw new AssertionError("No notification recorded for jobId=" + jobId + " within " + timeout);
    }
}
