package com.recruitflow.job.client;

import com.recruitflow.common.web.CorrelationIdFilter;
import io.github.resilience4j.bulkhead.annotation.Bulkhead;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import java.util.Map;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Sync REST call to AI Service - "you can't save the job as PROCESSING with structured
 * data you don't have yet" (design doc section 3's sync/async rule). The prompt itself is
 * built here, in JdParsePrompt - AI Service only ever sees "give me JSON back," never
 * business logic (design doc section 1: "Why AI is its own service").
 */
@Component
public class AiServiceClient {

    private final RestClient restClient;

    public AiServiceClient(RestClient aiServiceRestClient) {
        this.restClient = aiServiceRestClient;
    }

    /**
     * No fallback (Phase 9e): there's no non-LLM way to turn a raw JD into structured
     * skills/years/seniority, unlike Matching Service's RAG scoring, which can fall back
     * to similarity-only ranking. An open circuit / exhausted retries surfaces as
     * CallNotPermittedException, which GlobalExceptionHandler maps to a 503 - "AI Service
     * is down, try again shortly" - instead of a generic 500 or a crashed request thread.
     */
    @CircuitBreaker(name = "aiService")
    @Retry(name = "aiService")
    @Bulkhead(name = "aiService")
    @SuppressWarnings("unchecked")
    public Map<String, Object> completeJson(String prompt) {
        Map<String, Object> response = restClient.post()
            .uri("/completions/json")
            .headers(headers -> {
                String correlationId = MDC.get(CorrelationIdFilter.MDC_KEY);
                if (correlationId != null) {
                    headers.set(CorrelationIdFilter.HEADER_NAME, correlationId);
                }
            })
            .body(new CompletionJsonRequest(prompt))
            .retrieve()
            .body(Map.class);

        if (response == null) {
            throw new IllegalStateException("AI Service returned an empty JSON completion");
        }
        return response;
    }
}
