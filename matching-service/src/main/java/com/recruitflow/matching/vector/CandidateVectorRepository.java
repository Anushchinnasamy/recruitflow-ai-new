package com.recruitflow.matching.vector;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.postgresql.util.PGobject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Vector store seam. Designed for pgvector (Supabase / infra profile:
 * recruitflow.vector.mode=pgvector, candidate_vector.embedding vector(768) with
 * the <=> cosine operator), implemented locally without the pgvector extension:
 * embeddings are stored as JSON in candidate_vector_local and cosine similarity
 * is computed in Java. The live/local runtime does not require pgvector.
 */
@Repository
public class CandidateVectorRepository {

    private static final Logger log = LoggerFactory.getLogger(CandidateVectorRepository.class);

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final boolean pgvectorMode;

    public CandidateVectorRepository(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper,
            @Value("${recruitflow.vector.mode:local}") String vectorMode) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.pgvectorMode = "pgvector".equalsIgnoreCase(vectorMode);
    }

    @PostConstruct
    void initLocalTable() {
        if (!pgvectorMode) {
            jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS candidate_vector_local (
                    candidate_id UUID PRIMARY KEY,
                    embedding TEXT NOT NULL,
                    structured JSONB,
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )""");
            log.info("vector store mode=local (JSON embeddings + Java cosine, no pgvector needed)");
        } else {
            log.info("vector store mode=pgvector (candidate_vector, <=> cosine)");
        }
    }

    /** Idempotent upsert by candidateId - safe under at-least-once redelivery. */
    public void upsert(UUID candidateId, float[] embedding, Map<String, Object> structured) {
        if (pgvectorMode) {
            jdbcTemplate.update("""
                INSERT INTO candidate_vector (candidate_id, embedding, structured, updated_at)
                VALUES (?, ?::vector, ?::jsonb, now())
                ON CONFLICT (candidate_id)
                DO UPDATE SET embedding = excluded.embedding, structured = excluded.structured,
                    updated_at = excluded.updated_at
                """, candidateId, VectorFormat.toLiteral(embedding), writeJson(structured));
        } else {
            jdbcTemplate.update("""
                INSERT INTO candidate_vector_local (candidate_id, embedding, structured, updated_at)
                VALUES (?, ?, ?::jsonb, now())
                ON CONFLICT (candidate_id)
                DO UPDATE SET embedding = excluded.embedding, structured = excluded.structured,
                    updated_at = excluded.updated_at
                """, candidateId, writeJson(embedding), writeJson(structured));
        }
    }

    public List<CandidateSimilarity> topK(float[] queryEmbedding, int k) {
        if (pgvectorMode) {
            String literal = VectorFormat.toLiteral(queryEmbedding);
            return jdbcTemplate.query("""
                SELECT candidate_id, structured, 1 - (embedding <=> ?::vector) AS similarity
                FROM candidate_vector
                ORDER BY embedding <=> ?::vector
                LIMIT ?
                """,
                (rs, rowNum) -> new CandidateSimilarity(
                    rs.getObject("candidate_id", UUID.class),
                    rs.getDouble("similarity"),
                    readJson(rs.getObject("structured"))),
                literal, literal, k);
        }
        List<CandidateSimilarity> all = new ArrayList<>();
        jdbcTemplate.query("SELECT candidate_id, embedding, structured FROM candidate_vector_local",
            rs -> {
                float[] vector = readVector(rs.getString("embedding"));
                all.add(new CandidateSimilarity(
                    rs.getObject("candidate_id", UUID.class),
                    cosine(queryEmbedding, vector),
                    readJson(rs.getObject("structured"))));
            });
        all.sort(Comparator.comparingDouble(CandidateSimilarity::similarity).reversed());
        return all.stream().limit(k).toList();
    }

    public Optional<Map<String, Object>> findStructuredByCandidateId(UUID candidateId) {
        String table = pgvectorMode ? "candidate_vector" : "candidate_vector_local";
        List<Map<String, Object>> rows = jdbcTemplate.query(
            "SELECT structured FROM " + table + " WHERE candidate_id = ?",
            (rs, rowNum) -> readJson(rs.getObject("structured")),
            candidateId);
        return rows.stream().findFirst();
    }

    static double cosine(float[] a, float[] b) {
        int n = Math.min(a.length, b.length);
        double dot = 0, na = 0, nb = 0;
        for (int i = 0; i < n; i++) {
            dot += a[i] * b[i];
            na += a[i] * a[i];
            nb += b[i] * b[i];
        }
        if (na == 0 || nb == 0) {
            return 0;
        }
        return dot / (Math.sqrt(na) * Math.sqrt(nb));
    }

    private float[] readVector(String json) {
        try {
            return objectMapper.readValue(json, float[].class);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize stored embedding", e);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value != null ? value : Map.of());
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize value", e);
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> readJson(Object pgObject) {
        if (pgObject == null) {
            return Map.of();
        }
        try {
            String json = pgObject instanceof PGobject pg ? pg.getValue() : pgObject.toString();
            return objectMapper.readValue(json, Map.class);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize candidate structured profile", e);
        }
    }
}
