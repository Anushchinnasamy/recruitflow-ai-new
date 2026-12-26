package com.recruitflow.candidate.event;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.recruitflow.candidate.CandidateService;
import com.recruitflow.candidate.web.CreateCandidateRequest;
import com.recruitflow.common.events.CandidateDiscoveredEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Completes the enrichment loop (design doc section 4 step 3): Enrichment Service
 * publishes candidate.discovered with a profile shaped like CreateCandidateRequest;
 * this converts and persists it through the same create() path the REST endpoint uses,
 * so it naturally re-publishes candidate.created too - Matching Service never needs to
 * know whether a candidate came from the API or from enrichment.
 */
@Component
public class CandidateDiscoveredListener {

    private static final Logger log = LoggerFactory.getLogger(CandidateDiscoveredListener.class);

    private final CandidateService candidateService;
    private final ObjectMapper objectMapper;

    public CandidateDiscoveredListener(CandidateService candidateService, ObjectMapper objectMapper) {
        this.candidateService = candidateService;
        this.objectMapper = objectMapper;
    }

    @KafkaListener(topics = "candidate.discovered", groupId = "candidate-service", autoStartup = "${spring.kafka.listener.auto-startup:false}")
    public void onCandidateDiscovered(CandidateDiscoveredEvent event) {
        CreateCandidateRequest request = objectMapper.convertValue(event.profile(), CreateCandidateRequest.class);
        boolean inserted = candidateService.discover(request);
        log.info("candidate.discovered processed source={} externalRef={} inserted={}",
            request.source(), request.externalRef(), inserted);
    }
}
