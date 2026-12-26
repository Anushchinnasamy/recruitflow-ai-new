package com.recruitflow.candidate;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.recruitflow.candidate.event.CandidateEventPublisher;
import com.recruitflow.candidate.web.CandidateResponse;
import com.recruitflow.candidate.web.CreateCandidateRequest;
import com.recruitflow.candidate.web.SeedResult;
import com.recruitflow.candidate.web.UpdateCandidateRequest;
import com.recruitflow.common.exception.NotFoundException;
import com.recruitflow.common.transaction.AfterCommit;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CandidateService {

    private static final Logger log = LoggerFactory.getLogger(CandidateService.class);
    private static final String SEED_FILE = "seed/candidates.json";

    private final CandidateRepository repository;
    private final CandidateEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;

    public CandidateService(
        CandidateRepository repository, CandidateEventPublisher eventPublisher, ObjectMapper objectMapper) {
        this.repository = repository;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public CandidateResponse create(CreateCandidateRequest request) {
        Candidate candidate = new Candidate(
            request.name(), request.email(), request.source(), request.externalRef(), request.structured());
        repository.save(candidate);
        AfterCommit.run(() -> eventPublisher.publishCreated(candidate));
        return CandidateResponse.from(candidate);
    }

    @Transactional(readOnly = true)
    public CandidateResponse get(UUID id) {
        return CandidateResponse.from(findOrThrow(id));
    }

    @Transactional(readOnly = true)
    public List<CandidateResponse> list() {
        return repository.findAll().stream().map(CandidateResponse::from).toList();
    }

    @Transactional
    public CandidateResponse update(UUID id, UpdateCandidateRequest request) {
        Candidate candidate = findOrThrow(id);
        candidate.update(request.name(), request.email(), request.structured());
        AfterCommit.run(() -> eventPublisher.publishUpdated(candidate));
        return CandidateResponse.from(candidate);
    }

    @Transactional
    public void delete(UUID id) {
        Candidate candidate = findOrThrow(id);
        repository.delete(candidate);
    }

    /**
     * Idempotent by design: safe to call repeatedly (e.g. after a restart) without
     * duplicating candidates, since it checks the same (source, external_ref) dedup key
     * the DB constraint enforces before inserting each one.
     */
    @Transactional
    public SeedResult seed() {
        List<CreateCandidateRequest> seedCandidates = loadSeedFile();
        int inserted = 0;
        int skipped = 0;

        for (CreateCandidateRequest request : seedCandidates) {
            if (repository.existsBySourceAndExternalRef(request.source(), request.externalRef())) {
                skipped++;
                continue;
            }
            create(request);
            inserted++;
        }

        log.info("seed complete: inserted={} skipped={} total={}", inserted, skipped, seedCandidates.size());
        return new SeedResult(inserted, skipped, seedCandidates.size());
    }

    /**
     * Consumed from candidate.discovered (Phase 6) - same idempotency reasoning as
     * seed(): Enrichment Service may resurface the same external candidate across
     * multiple enrichment runs (finite mock pool, or GitHub returning the same login
     * for overlapping skill searches), so this is a no-op rather than a constraint
     * violation on a repeat.
     */
    @Transactional
    public boolean discover(CreateCandidateRequest request) {
        if (repository.existsBySourceAndExternalRef(request.source(), request.externalRef())) {
            log.info("skipping already-known discovered candidate source={} externalRef={}",
                request.source(), request.externalRef());
            return false;
        }
        create(request);
        return true;
    }

    private Candidate findOrThrow(UUID id) {
        return repository.findById(id)
            .orElseThrow(() -> new NotFoundException("Candidate not found: " + id));
    }

    private List<CreateCandidateRequest> loadSeedFile() {
        try (InputStream in = new ClassPathResource(SEED_FILE).getInputStream()) {
            return objectMapper.readValue(in, objectMapper.getTypeFactory()
                .constructCollectionType(List.class, CreateCandidateRequest.class));
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load seed file: " + SEED_FILE, e);
        }
    }
}
