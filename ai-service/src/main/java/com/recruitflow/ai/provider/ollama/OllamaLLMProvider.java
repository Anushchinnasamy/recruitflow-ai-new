package com.recruitflow.ai.provider.ollama;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.recruitflow.ai.provider.LLMProvider;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
@ConditionalOnProperty(name = "ai.provider", havingValue = "ollama")
public class OllamaLLMProvider implements LLMProvider {

    private final RestClient ollamaRestClient;
    private final ObjectMapper objectMapper;
    private final String completionModel;

    public OllamaLLMProvider(
        RestClient ollamaRestClient,
        ObjectMapper objectMapper,
        @Value("${ollama.completion-model}") String completionModel) {
        this.ollamaRestClient = ollamaRestClient;
        this.objectMapper = objectMapper;
        this.completionModel = completionModel;
    }

    @Override
    public String complete(String prompt) {
        return generate(OllamaGenerateRequest.text(completionModel, prompt)).response();
    }

    @Override
    @SuppressWarnings("unchecked")
    public Map<String, Object> completeJson(String prompt) {
        // Ollama's format=json guarantees syntactically valid JSON, but it still comes
        // back as a plain string inside `response` - one more parse to get real objects.
        String rawJson = generate(OllamaGenerateRequest.json(completionModel, prompt)).response();
        try {
            Map<String, Object> result = new java.util.LinkedHashMap<>(
                objectMapper.readValue(rawJson, Map.class));
            result.put("_aiProvider", "ollama");
            return result;
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Ollama's format=json response wasn't valid JSON: " + rawJson, e);
        }
    }

    private OllamaGenerateResponse generate(OllamaGenerateRequest request) {
        OllamaGenerateResponse response = ollamaRestClient.post()
            .uri("/api/generate")
            .body(request)
            .retrieve()
            .body(OllamaGenerateResponse.class);

        if (response == null) {
            throw new IllegalStateException("Ollama returned an empty generate response");
        }
        return response;
    }
}
