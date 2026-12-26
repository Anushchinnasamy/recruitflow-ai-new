package com.recruitflow.ai.web;

import com.recruitflow.ai.provider.EmbeddingProvider;
import com.recruitflow.ai.provider.LLMProvider;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Model access only - deliberately generic. JD-parsing prompts, candidate-scoring
 * prompts, etc. belong in the services that call this one, not here (see design doc
 * section 1: "Why AI is its own service").
 */
@Tag(name = "AI Service", description = "Embeddings and LLM completions - Gemini primary, deterministic fallback, Ollama optional")
@RestController
public class AiController {

    private final EmbeddingProvider embeddingProvider;
    private final LLMProvider llmProvider;

    public AiController(EmbeddingProvider embeddingProvider, LLMProvider llmProvider) {
        this.embeddingProvider = embeddingProvider;
        this.llmProvider = llmProvider;
    }

    @PostMapping("/embeddings")
    public EmbeddingResponse embed(@RequestBody EmbeddingRequest request) {
        requireText(request.text(), "text");
        return new EmbeddingResponse(embeddingProvider.embed(request.text()));
    }

    @PostMapping("/completions")
    public CompletionResponse complete(@RequestBody CompletionRequest request) {
        requireText(request.prompt(), "prompt");
        return new CompletionResponse(llmProvider.complete(request.prompt()));
    }

    @PostMapping("/completions/json")
    public Map<String, Object> completeJson(@RequestBody CompletionRequest request) {
        requireText(request.prompt(), "prompt");
        return llmProvider.completeJson(request.prompt());
    }

    private void requireText(String value, String fieldName) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(fieldName + " must not be blank");
        }
    }
}
