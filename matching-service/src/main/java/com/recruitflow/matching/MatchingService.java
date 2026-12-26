package com.recruitflow.matching;

import com.recruitflow.matching.client.AiServiceClient;
import com.recruitflow.matching.client.CandidateServiceClient;
import com.recruitflow.matching.client.CandidateSummary;
import com.recruitflow.matching.vector.CandidateSimilarity;
import com.recruitflow.matching.vector.CandidateVectorRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class MatchingService {

    private static final Logger log = LoggerFactory.getLogger(MatchingService.class);

    private final AiServiceClient aiServiceClient;
    private final CandidateServiceClient candidateServiceClient;
    private final CandidateVectorRepository vectorRepository;
    private final CandidateTextFormatter textFormatter;

    public MatchingService(
        AiServiceClient aiServiceClient,
        CandidateServiceClient candidateServiceClient,
        CandidateVectorRepository vectorRepository,
        CandidateTextFormatter textFormatter) {
        this.aiServiceClient = aiServiceClient;
        this.candidateServiceClient = candidateServiceClient;
        this.vectorRepository = vectorRepository;
        this.textFormatter = textFormatter;
    }

    /**
     * Shared by the candidate.created consumer and /backfill - both just need "embed
     * this candidate's profile and upsert its vector," idempotently either way.
     */
    public void embedAndStore(UUID candidateId, Map<String, Object> structured) {
        String text = textFormatter.toEmbeddableText(structured);
        float[] embedding = aiServiceClient.embed(text);
        vectorRepository.upsert(candidateId, embedding, structured);
        log.info("stored vector for candidateId={}", candidateId);
    }

    public List<CandidateSimilarity> search(String jdText, int topK) {
        float[] queryEmbedding = aiServiceClient.embed(jdText);
        return vectorRepository.topK(queryEmbedding, topK);
    }

    public int backfill() {
        List<CandidateSummary> candidates = candidateServiceClient.listAll();
        for (CandidateSummary candidate : candidates) {
            embedAndStore(candidate.id(), candidate.structured());
        }
        log.info("backfill complete: processed={}", candidates.size());
        return candidates.size();
    }
}
