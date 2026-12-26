package com.recruitflow.ai.provider.gemini;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Google Gemini generateContent / embedContent client. The API key comes ONLY
 * from the GEMINI_API_KEY environment variable (never a committed file); model
 * from GEMINI_MODEL (default gemini-2.0-flash). No key -> callers fall back to
 * deterministic local behaviour, so the stack runs with zero AI infra.
 */
@Component
public class GeminiClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String model;
    private final String embeddingModel;

    public GeminiClient(
            ObjectMapper objectMapper,
            @Value("${gemini.api-key:${GEMINI_API_KEY:}}") String apiKey,
            @Value("${gemini.model:${GEMINI_MODEL:gemini-2.0-flash}}") String model,
            @Value("${gemini.embedding-model:${GEMINI_EMBEDDING_MODEL:text-embedding-004}}") String embeddingModel,
            @Value("${gemini.base-url:https://generativelanguage.googleapis.com}") String baseUrl,
            @Value("${gemini.read-timeout-ms:30000}") long readTimeoutMs) {
        this.objectMapper = objectMapper;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = model;
        this.embeddingModel = embeddingModel;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        this.restClient = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
        if (!isConfigured()) {
            log.warn("GEMINI_API_KEY not set - AI service will use deterministic local fallback "
                + "(set GEMINI_API_KEY env var to enable Gemini {})", model);
        } else {
            log.info("Gemini configured model={} embeddingModel={}", model, embeddingModel);
        }
    }

    public boolean isConfigured() {
        return !apiKey.isBlank();
    }

    public String model() {
        return model;
    }

    /** generateContent; json=true asks Gemini for an application/json response. */
    public String generate(String prompt, boolean json) {
        Map<String, Object> generationConfig;
        if (json && prompt.toLowerCase().contains("candidate resume")) {
            generationConfig = Map.of("temperature", 0, "responseMimeType", "application/json",
                "responseSchema", resumeSchema());
        } else if (json) {
            generationConfig = Map.of("temperature", 0, "responseMimeType", "application/json");
        } else {
            generationConfig = Map.of("temperature", 0.4);
        }
        Map<String, Object> body = Map.of(
            "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
            "generationConfig", generationConfig);
        String raw = restClient.post()
            .uri("/v1beta/models/{model}:generateContent", model)
            .header("x-goog-api-key", apiKey)
            .contentType(MediaType.APPLICATION_JSON)
            .body(body)
            .retrieve()
            .body(String.class);
        try {
            JsonNode root = objectMapper.readTree(raw);
            JsonNode parts = root.path("candidates").path(0).path("content").path("parts");
            StringBuilder text = new StringBuilder();
            for (JsonNode part : parts) {
                text.append(part.path("text").asText(""));
            }
            if (text.isEmpty()) {
                throw new IllegalStateException("Gemini returned no text: " + root.path("promptFeedback"));
            }
            return text.toString();
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse Gemini generateContent response", e);
        }
    }

    private Map<String, Object> resumeSchema() {
        Map<String, Object> str = Map.of("type", "STRING");
        Map<String, Object> strArray = Map.of("type", "ARRAY", "items", str);
        return Map.of("type", "OBJECT", "properties", Map.ofEntries(
            Map.entry("name", str), Map.entry("email", str), Map.entry("phone", str),
            Map.entry("location", str), Map.entry("currentRole", str),
            Map.entry("experienceYears", Map.of("type", "NUMBER")),
            Map.entry("skills", strArray), Map.entry("summary", str),
            Map.entry("linkedin", str), Map.entry("github", str),
            Map.entry("education", strArray), Map.entry("companies", strArray)),
            "required", List.of("name", "email", "phone", "location", "currentRole",
                "experienceYears", "skills", "summary", "linkedin", "github", "education", "companies"));
    }

    /** embedContent at 768 dimensions to match the local/pgvector schema. */
    public float[] embed(String text) {
        Map<String, Object> body = Map.of(
            "model", "models/" + embeddingModel,
            "content", Map.of("parts", List.of(Map.of("text", text))),
            "outputDimensionality", 768);
        String raw = restClient.post()
            .uri("/v1beta/models/{model}:embedContent", embeddingModel)
            .header("x-goog-api-key", apiKey)
            .contentType(MediaType.APPLICATION_JSON)
            .body(body)
            .retrieve()
            .body(String.class);
        try {
            JsonNode values = objectMapper.readTree(raw).path("embedding").path("values");
            if (!values.isArray() || values.isEmpty()) {
                throw new IllegalStateException("Gemini embedContent returned no values");
            }
            float[] vector = new float[values.size()];
            for (int i = 0; i < values.size(); i++) {
                vector[i] = (float) values.get(i).asDouble();
            }
            return vector;
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse Gemini embedContent response", e);
        }
    }
}
