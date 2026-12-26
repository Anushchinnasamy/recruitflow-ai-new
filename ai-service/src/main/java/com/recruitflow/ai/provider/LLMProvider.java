package com.recruitflow.ai.provider;

import java.util.Map;

/**
 * Prompt -> completion. Same swap-point reasoning as EmbeddingProvider: this service
 * only ever hands out raw model access, never business prompts (JD parsing, scoring
 * logic lives in the calling services).
 */
public interface LLMProvider {

    String complete(String prompt);

    /**
     * Forces the model to return valid JSON and parses it before handing it back, so
     * every caller (Job Service's JD parse, Matching's scoring) gets a real object
     * instead of hand-rolling JSON-extraction-from-free-text themselves.
     */
    Map<String, Object> completeJson(String prompt);
}
