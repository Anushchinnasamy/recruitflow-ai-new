package com.recruitflow.ai.provider.gemini;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.recruitflow.ai.provider.LLMProvider;
import com.recruitflow.ai.provider.fallback.DeterministicAi;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Primary LLM provider: Gemini generateContent for JD extraction, candidate
 * scoring and resume extraction (the prompts live in Job/Matching services).
 * Graceful fallback: no GEMINI_API_KEY, or any Gemini error, returns the
 * deterministic local result instead of failing the request.
 * Ollama remains available as an optional provider (ai.provider=ollama).
 */
@Component
@ConditionalOnProperty(name = "ai.provider", havingValue = "gemini", matchIfMissing = true)
public class GeminiLLMProvider implements LLMProvider {

    private static final Logger log = LoggerFactory.getLogger(GeminiLLMProvider.class);

    private final GeminiClient gemini;
    private final ObjectMapper objectMapper;

    public GeminiLLMProvider(GeminiClient gemini, ObjectMapper objectMapper) {
        this.gemini = gemini;
        this.objectMapper = objectMapper;
    }

    @Override
    public String complete(String prompt) {
        if (!gemini.isConfigured()) {
            return fallbackText(prompt);
        }
        try {
            return gemini.generate(prompt, false);
        } catch (Exception e) {
            log.warn("Gemini generateContent failed ({}), using deterministic fallback", e.toString());
            return fallbackText(prompt);
        }
    }

    @Override
    @SuppressWarnings("unchecked")
    public Map<String, Object> completeJson(String prompt) {
        if (!gemini.isConfigured()) {
            return fallbackJson(prompt);
        }
        try {
            String raw = gemini.generate(prompt, true);
            String cleaned = raw.trim()
                .replaceAll("(?s)^```(?:json)?\\s*", "")
                .replaceAll("(?s)\\s*```$", "");
            Map<String, Object> result = new java.util.LinkedHashMap<>(
                objectMapper.readValue(cleaned, Map.class));
            result.put("_aiProvider", "gemini");
            return result;
        } catch (Exception e) {
            log.warn("Gemini JSON completion failed ({}), using deterministic fallback", e.toString());
            return fallbackJson(prompt);
        }
    }

    private Map<String, Object> fallbackJson(String prompt) {
        String lower = prompt.toLowerCase();
        Map<String, Object> result = (lower.contains("scoring how well") || lower.contains("\"score\""))
            ? DeterministicAi.score(prompt)
            // JD extraction and resume extraction share the structured shape.
            : DeterministicAi.extractStructured(prompt);
        result.put("_aiProvider", "deterministic-fallback");
        return result;
    }

    private String fallbackText(String prompt) {
        return "Deterministic local fallback response (GEMINI_API_KEY not configured). "
            + "Extracted skills: " + String.join(", ", DeterministicAi.extractSkills(prompt));
    }
}
