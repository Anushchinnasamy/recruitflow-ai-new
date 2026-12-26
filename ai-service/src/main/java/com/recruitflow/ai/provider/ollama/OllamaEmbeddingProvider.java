package com.recruitflow.ai.provider.ollama;

import com.recruitflow.ai.provider.EmbeddingProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component("delegateEmbeddingProvider")
@ConditionalOnProperty(name = "ai.provider", havingValue = "ollama")
public class OllamaEmbeddingProvider implements EmbeddingProvider {

    private final RestClient ollamaRestClient;
    private final String embeddingModel;

    public OllamaEmbeddingProvider(
        RestClient ollamaRestClient,
        @Value("${ollama.embedding-model}") String embeddingModel) {
        this.ollamaRestClient = ollamaRestClient;
        this.embeddingModel = embeddingModel;
    }

    @Override
    public float[] embed(String text) {
        OllamaEmbeddingResponse response = ollamaRestClient.post()
            .uri("/api/embeddings")
            .body(new OllamaEmbeddingRequest(embeddingModel, text))
            .retrieve()
            .body(OllamaEmbeddingResponse.class);

        if (response == null) {
            throw new IllegalStateException("Ollama returned an empty embedding response");
        }
        return response.embedding();
    }
}
