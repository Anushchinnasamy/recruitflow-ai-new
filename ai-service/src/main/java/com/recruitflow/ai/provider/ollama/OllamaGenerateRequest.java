package com.recruitflow.ai.provider.ollama;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * `format` is Ollama's "force valid JSON output" switch - null (omitted) for plain-text
 * completions, "json" for completeJson(). `stream=false` so we get one response object
 * instead of a chunked stream, since AI Service just relays a single answer synchronously.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
record OllamaGenerateRequest(String model, String prompt, boolean stream, String format) {

    static OllamaGenerateRequest text(String model, String prompt) {
        return new OllamaGenerateRequest(model, prompt, false, null);
    }

    static OllamaGenerateRequest json(String model, String prompt) {
        return new OllamaGenerateRequest(model, prompt, false, "json");
    }
}
