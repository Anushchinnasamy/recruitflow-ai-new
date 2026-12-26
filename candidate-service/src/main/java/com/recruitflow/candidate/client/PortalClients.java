package com.recruitflow.candidate.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.recruitflow.common.exception.NotFoundException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.web.client.RestClientBuilderConfigurer;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

/**
 * Sync calls from the candidate portal to peer services. Job lookup is required
 * (applying to a job we cannot verify must fail); AI scoring, matching-row sync and
 * the HR notification are best-effort with deterministic/local fallbacks upstream,
 * so a peer outage never loses an application.
 */
@Component
public class PortalClients {

    private static final Logger log = LoggerFactory.getLogger(PortalClients.class);

    private final RestClient jobClient;
    private final RestClient aiClient;
    private final RestClient matchingClient;
    private final RestClient notificationClient;

    public PortalClients(
            RestClient.Builder builder,
            @Value("${job-service.base-url:http://localhost:9084}") String jobBaseUrl,
            @Value("${ai-service.base-url:http://localhost:9081}") String aiBaseUrl,
            @Value("${matching-service.base-url:http://localhost:9083}") String matchingBaseUrl,
            @Value("${notification-service.base-url:http://localhost:9087}") String notificationBaseUrl) {
        this.jobClient = client(builder, jobBaseUrl, 15);
        this.aiClient = client(builder, aiBaseUrl, 60);
        this.matchingClient = client(builder, matchingBaseUrl, 15);
        this.notificationClient = client(builder, notificationBaseUrl, 15);
    }

    private RestClient client(RestClient.Builder builder, String baseUrl, long readSeconds) {
        var settings = ClientHttpRequestFactorySettings.DEFAULTS
            .withConnectTimeout(Duration.ofSeconds(3))
            .withReadTimeout(Duration.ofSeconds(readSeconds));
        return builder.clone().baseUrl(baseUrl)
            .requestFactory(ClientHttpRequestFactories.get(settings)).build();
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record JobSummary(UUID id, String rawJd, Map<String, Object> structured, String status) {
        public String title() {
            Object t = structured != null ? structured.get("title") : null;
            return t != null && !t.toString().isBlank() ? t.toString() : "Untitled role";
        }
    }

    public JobSummary getJob(UUID jobId) {
        try {
            JobSummary job = jobClient.get().uri("/jobs/{id}", jobId).retrieve().body(JobSummary.class);
            if (job == null) {
                throw new NotFoundException("Job not found: " + jobId);
            }
            return job;
        } catch (HttpClientErrorException.NotFound e) {
            throw new NotFoundException("Job not found: " + jobId);
        } catch (NotFoundException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Job service is unavailable - please try again shortly");
        }
    }

    /** Empty when ai-service is unreachable; caller falls back deterministically. */
    @SuppressWarnings("unchecked")
    public Optional<Map<String, Object>> aiCompleteJson(String prompt) {
        try {
            Map<String, Object> response = aiClient.post().uri("/completions/json")
                .body(Map.of("prompt", prompt)).retrieve().body(Map.class);
            return Optional.ofNullable(response);
        } catch (Exception e) {
            log.warn("ai-service /completions/json unavailable ({}), using local fallback", e.toString());
            return Optional.empty();
        }
    }

    /** Upsert this applicant into the job's match pipeline without wiping other matches. */
    public void syncApplicationMatch(UUID jobId, UUID candidateId, int score, String reasoning,
            List<String> concerns, Map<String, Object> structuredJd) {
        try {
            matchingClient.post().uri("/matches/application-score")
                .body(Map.of(
                    "jobId", jobId.toString(),
                    "candidateId", candidateId.toString(),
                    "score", score,
                    "reasoning", reasoning != null ? reasoning : "",
                    "concerns", concerns != null ? concerns : List.of(),
                    "structuredJd", structuredJd != null ? structuredJd : Map.of()))
                .retrieve().toBodilessEntity();
        } catch (Exception e) {
            log.warn("matching-service application-score sync failed jobId={} candidateId={}: {}",
                jobId, candidateId, e.toString());
        }
    }

    /** HR "new application" notification via notification-service's internal endpoint. */
    public void notifyHrApplication(UUID jobId, String jobTitle, String candidateName,
            String candidateEmail, UUID applicationId, Integer matchScore) {
        try {
            notificationClient.post().uri("/notifications/internal/application-received")
                .body(Map.of(
                    "jobId", jobId.toString(),
                    "jobTitle", jobTitle != null ? jobTitle : "",
                    "candidateName", candidateName != null ? candidateName : "",
                    "candidateEmail", candidateEmail != null ? candidateEmail : "",
                    "applicationId", applicationId.toString(),
                    "matchScore", matchScore != null ? matchScore : 0))
                .retrieve().toBodilessEntity();
        } catch (Exception e) {
            log.warn("notification-service application-received failed jobId={}: {}", jobId, e.toString());
        }
    }

    /**
     * In-app + email notification for a thread message / request-info via
     * notification-service's internal endpoint. Best-effort: returns false
     * (and logs) when notification-service is unreachable - the message
     * itself is already saved in candidate-service either way. Actual email
     * delivery (SMTP vs log-only) is notification-service's mail mode.
     */
    public boolean notifyApplicationMessage(UUID applicationId, UUID jobId, String jobTitle,
            String candidateName, String candidateEmail, String senderRole,
            String senderEmail, String senderName, String kind, String body) {
        try {
            notificationClient.post().uri("/notifications/internal/application-message")
                .body(Map.of(
                    "applicationId", applicationId.toString(),
                    "jobId", jobId != null ? jobId.toString() : "",
                    "jobTitle", jobTitle != null ? jobTitle : "",
                    "candidateName", candidateName != null ? candidateName : "",
                    "candidateEmail", candidateEmail != null ? candidateEmail : "",
                    "senderRole", senderRole != null ? senderRole : "",
                    "senderEmail", senderEmail != null ? senderEmail : "",
                    "senderName", senderName != null ? senderName : "",
                    "kind", kind != null ? kind : "MESSAGE",
                    "body", body != null ? body : ""))
                .retrieve().toBodilessEntity();
            return true;
        } catch (Exception e) {
            log.warn("notification-service application-message failed applicationId={}: {}",
                applicationId, e.toString());
            return false;
        }
    }

    /**
     * In-app + email "you're invited to apply" via notification-service's
     * internal endpoint. Best-effort: the invitation row is already saved, so
     * an unreachable notification-service only loses the alert, not the invite.
     * Email delivery (SMTP vs log-only) is notification-service's mail mode.
     */
    public void notifyJobInvitation(UUID invitationId, UUID jobId, String jobTitle,
            String company, String candidateName, String candidateEmail, int score,
            String reasoning, java.time.Instant expiresAt) {
        try {
            notificationClient.post().uri("/notifications/internal/job-invitation")
                .body(Map.of(
                    "invitationId", invitationId.toString(),
                    "jobId", jobId.toString(),
                    "jobTitle", jobTitle != null ? jobTitle : "",
                    "company", company != null ? company : "",
                    "candidateName", candidateName != null ? candidateName : "",
                    "candidateEmail", candidateEmail != null ? candidateEmail : "",
                    "score", score,
                    "reasoning", reasoning != null ? reasoning : "",
                    "expiresAt", expiresAt != null ? expiresAt.toString() : ""))
                .retrieve().toBodilessEntity();
        } catch (Exception e) {
            log.warn("notification-service job-invitation failed invitationId={}: {}",
                invitationId, e.toString());
        }
    }

    /** Local mode: direct localhost base-urls. Infra mode: Eureka names via LB. */
    @Configuration
    static class PortalClientConfig {

        @Bean
        @org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(
            name = "recruitflow.discovery.mode", havingValue = "local", matchIfMissing = true)
        RestClient.Builder portalRestClientBuilder(RestClientBuilderConfigurer configurer) {
            return configurer.configure(RestClient.builder());
        }

        @Bean
        @LoadBalanced
        @org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(
            name = "recruitflow.discovery.mode", havingValue = "eureka")
        RestClient.Builder eurekaPortalRestClientBuilder(RestClientBuilderConfigurer configurer) {
            return configurer.configure(RestClient.builder());
        }
    }
}
