package com.recruitflow.candidate.web;

import com.recruitflow.candidate.CandidateService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Candidate Service", description = "Candidate profiles - source of truth. Publishes candidate.created / candidate.updated.")
@RestController
@RequestMapping("/candidates")
public class CandidateController {

    private final CandidateService candidateService;

    public CandidateController(CandidateService candidateService) {
        this.candidateService = candidateService;
    }

    @PostMapping
    public ResponseEntity<CandidateResponse> create(@RequestBody CreateCandidateRequest request) {
        CandidateResponse created = candidateService.create(request);
        return ResponseEntity.created(URI.create("/candidates/" + created.id())).body(created);
    }

    @GetMapping("/{id}")
    public CandidateResponse get(@PathVariable UUID id) {
        return candidateService.get(id);
    }

    @GetMapping
    public List<CandidateResponse> list() {
        return candidateService.list();
    }

    @PutMapping("/{id}")
    public CandidateResponse update(@PathVariable UUID id, @RequestBody UpdateCandidateRequest request) {
        return candidateService.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        candidateService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/seed")
    public SeedResult seed() {
        return candidateService.seed();
    }
}
