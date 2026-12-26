package com.recruitflow.ai.provider.gemini;

import com.recruitflow.ai.provider.EmbeddingProvider;
import com.recruitflow.ai.provider.fallback.DeterministicAi;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Gemini embeddings when a key is configured; deterministic hashed embeddings
 * otherwise (same 768 dimensions, so stored vectors stay comparable in shape).
 */
@Component("delegateEmbeddingProvider")
@ConditionalOnProperty(name = "ai.provider", havingValue = "gemini", matchIfMissing = true)
public class GeminiEmbeddingProvider implements EmbeddingProvider {

    private static final Logger log = LoggerFactory.getLogger(GeminiEmbeddingProvider.class);

    private final GeminiClient gemini;

    public GeminiEmbeddingProvider(GeminiClient gemini) {
        this.gemini = gemini;
    }

    @Override
    public float[] embed(String text) {
        if (!gemini.isConfigured()) {
            return DeterministicAi.embed(text);
        }
        try {
            return gemini.embed(text);
        } catch (Exception e) {
            log.warn("Gemini embedContent failed ({}), using deterministic embedding", e.toString());
            return DeterministicAi.embed(text);
        }
    }
}
