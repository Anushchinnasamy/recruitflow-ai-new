package com.recruitflow.matching.client;

import com.recruitflow.common.web.CorrelationIdFilter;
import io.github.resilience4j.bulkhead.annotation.Bulkhead;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Sync REST call to AI Service, per design doc section 3's rule: "you can't rank/search
 * without the embedding, so this is a phone call, not a WhatsApp message." Every future
 * caller of AI Service in other phases should follow this same shape.
 */
@Component
public class AiServiceClient {

    private static final Logger log = LoggerFactory.getLogger(AiServiceClient.class);

    private final RestClient restClient;

    public AiServiceClient(@Qualifier("aiServiceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    /**
     * No fallback possible here (Phase 9e) - without an embedding there's nothing to
     * vector-search against, so an open circuit / exhausted retries just fails this job's
     * ranking loudly (see JobCreatedListener) rather than silently degrading.
     */
    @CircuitBreaker(name = "aiService")
    @Retry(name = "aiService")
    @Bulkhead(name = "aiService")
    public float[] embed(String text) {
        EmbedResponse response = restClient.post()
            .uri("/embeddings")
            .headers(headers -> {
                String correlationId = MDC.get(CorrelationIdFilter.MDC_KEY);
                if (correlationId != null) {
                    headers.set(CorrelationIdFilter.HEADER_NAME, correlationId);
                }
            })
            .body(new EmbedRequest(text))
            .retrieve()
            .body(EmbedResponse.class);

        if (response == null) {
            throw new IllegalStateException("AI Service returned an empty embedding response");
        }
        return response.embedding();
    }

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

    /**
     * The RAG-scoring entry point RankingService actually calls (Phase 9e) - unlike
     * embed(), this one HAS a sane fallback: the vector similarity that got this
     * candidate into the top-K in the first place is a real (if cruder) relevance signal
     * on its own. Deliberately a separate method from completeJson() rather than adding
     * @CircuitBreaker there directly: the fallback needs the candidate's similarity
     * score, which only the caller (RankingService) has, so it has to be a parameter
     * here - and Resilience4j's annotation proxying only works through a call from a
     * different bean, so this can't just be inlined into RankingService's loop without
     * losing the interception.
     */
    @CircuitBreaker(name = "aiService", fallbackMethod = "fallbackScore")
    @Retry(name = "aiService")
    @Bulkhead(name = "aiService")
    public Map<String, Object> scoreCandidate(String prompt, double similarity) {
        return completeJson(prompt);
    }

    @SuppressWarnings("unused")
    private Map<String, Object> fallbackScore(String prompt, double similarity, Throwable t) {
        log.warn("AI Service unavailable for RAG scoring ({}) - falling back to similarity-only ranking", t.toString());
        int score = (int) Math.round(similarity * 100);
        return Map.of(
            "score", score,
            "reasoning", "AI Service was unavailable - ranked by semantic similarity only, not LLM-reviewed.",
            "concerns", List.of("AI Service unavailable during ranking")
        );
    }
}
