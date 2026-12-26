package com.recruitflow.notification.email;

import com.recruitflow.notification.Notification;
import com.recruitflow.notification.NotificationRepository;
import com.recruitflow.notification.NotificationStatus;
import jakarta.mail.internet.MimeMessage;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;

/**
 * Split out from the orchestrator for the same reason as Matching Service's
 * FeedbackRescoreExecutor (CONVENTIONS.md Phase 7): @Async only takes effect on a real
 * cross-bean call, and a real SMTP round-trip plus a bounded retry loop is exactly the
 * kind of slow, event-triggered work that shouldn't run on the Kafka listener thread.
 *
 * No PENDING row is ever written - a Notification only exists once the outcome (sent,
 * exhausted retries, or simulated) is known, per the addendum's status enum.
 */
@Component
public class EmailDispatcher {

    private static final Logger log = LoggerFactory.getLogger(EmailDispatcher.class);

    private final JavaMailSender mailSender;
    private final TemplateEngine templateEngine;
    private final NotificationRepository notificationRepository;
    private final String fromAddress;
    private final int maxAttempts;
    private final long retryBackoffMs;
    private final boolean logOnly;

    public EmailDispatcher(
        JavaMailSender mailSender,
        TemplateEngine templateEngine,
        NotificationRepository notificationRepository,
        @Value("${notification.from-address}") String fromAddress,
        @Value("${notification.max-attempts}") int maxAttempts,
        @Value("${notification.retry-backoff-ms}") long retryBackoffMs,
        @Value("${notification.mail.mode:log}") String mailMode,
        @Value("${spring.mail.username:}") String mailUsername) {
        this.mailSender = mailSender;
        this.templateEngine = templateEngine;
        this.notificationRepository = notificationRepository;
        this.fromAddress = fromAddress;
        this.maxAttempts = maxAttempts;
        this.retryBackoffMs = retryBackoffMs;
        // Local default is log-only: no SMTP server/credentials needed to run or
        // verify the full flow. Set notification.mail.mode=smtp (infra profile)
        // with MAIL_* env vars for real delivery. SMTP requested but no
        // credentials configured also stays log-only (recorded LOGGED, never
        // claimed SENT) instead of failing every send.
        boolean smtpRequested = "smtp".equalsIgnoreCase(mailMode);
        boolean smtpConfigured = mailUsername != null && !mailUsername.isBlank();
        this.logOnly = !smtpRequested || !smtpConfigured;
        if (smtpRequested && !smtpConfigured) {
            log.warn("notification.mail.mode=smtp but no MAIL_USERNAME configured - "
                + "emails will be LOGGED only, not sent");
        }
    }

    /**
     * Real send, with retry-with-backoff (addendum 3.4: "reuse Resilience4j from Phase
     * 9e once that's built" - it isn't yet, so this is the honest hand-rolled
     * equivalent). After max-attempts is exhausted the failure is persisted as
     * FAILED, never silently dropped - a human can find it via GET /notifications.
     */
    @Async
    public void sendReal(EmailRequest request) {
        String html = render(request.templateName(), request.templateModel());
        if (logOnly) {
            save(request, NotificationStatus.LOGGED, 0, Instant.now());
            log.info("email LOGGED (log-only mail mode, not sent) type={} recipient={} subject={} jobId={}",
                request.type(), request.recipientEmail(), request.subject(), request.jobId());
            return;
        }
        int attempts = 0;
        Exception lastError = null;

        while (attempts < maxAttempts) {
            attempts++;
            try {
                send(request.recipientEmail(), request.subject(), html);
                save(request, NotificationStatus.SENT, attempts, Instant.now());
                log.info("email sent type={} recipient={} attempts={}", request.type(), request.recipientEmail(), attempts);
                return;
            } catch (Exception e) {
                lastError = e;
                log.warn("email send attempt {}/{} failed type={} recipient={}: {}",
                    attempts, maxAttempts, request.type(), request.recipientEmail(), e.getMessage());
                if (attempts < maxAttempts) {
                    backoff(attempts);
                }
            }
        }

        save(request, NotificationStatus.FAILED, attempts, null);
        log.error("email permanently failed after {} attempts type={} recipient={}",
            attempts, request.type(), request.recipientEmail(), lastError);
    }

    /** Addendum 3.2: GITHUB/EXTERNAL_MOCK candidates never opted in - logged, never actually sent. No network I/O, so no async needed. */
    public void recordSimulated(EmailRequest request) {
        save(request, NotificationStatus.SIMULATED, 0, null);
        log.info("email simulated (non-consenting source) type={} recipient={} jobId={}",
            request.type(), request.recipientEmail(), request.jobId());
    }

    private void send(String to, String subject, String html) throws Exception {
        MimeMessage message = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
        helper.setFrom(fromAddress);
        helper.setTo(to);
        helper.setSubject(subject);
        helper.setText(html, true);
        mailSender.send(message);
    }

    private String render(String templateName, java.util.Map<String, Object> model) {
        Context context = new Context();
        context.setVariables(model);
        return templateEngine.process(templateName, context);
    }

    private void save(EmailRequest request, NotificationStatus status, int attempts, Instant sentAt) {
        Notification notification = new Notification(
            request.recipientEmail(), request.type(), status,
            request.jobId(), request.matchId(), request.applicationId(),
            request.title() != null ? request.title() : request.subject(),
            request.message(), attempts, sentAt);
        notificationRepository.save(notification);
    }

    private void backoff(int attemptJustFinished) {
        try {
            Thread.sleep(retryBackoffMs * attemptJustFinished);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
