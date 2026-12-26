package com.recruitflow.ai.provider;

/**
 * Turns text into a vector. The only implementation today calls local Ollama; swapping
 * to Azure OpenAI later means writing one new class behind this interface - nothing
 * that calls embed() needs to change.
 */
public interface EmbeddingProvider {

    float[] embed(String text);
}
