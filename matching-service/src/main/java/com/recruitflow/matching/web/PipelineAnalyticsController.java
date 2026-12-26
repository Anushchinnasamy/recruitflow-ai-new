package com.recruitflow.matching.web;

import com.recruitflow.common.exception.NotFoundException;
import com.recruitflow.matching.client.CandidateServiceClient;
import com.recruitflow.matching.client.CandidateSummary;
import com.recruitflow.matching.ranking.JobCandidateMatch;
import com.recruitflow.matching.ranking.JobCandidateMatchRepository;
import com.recruitflow.matching.ranking.MatchOrigin;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * HR pipeline board + dashboard analytics, computed from real match rows in
 * PostgreSQL. Candidate names come from Candidate Service; job titles from
 * the structured JD stored on each match. No local/demo data anywhere.
 */
@Tag(name = "Matching Service - Pipeline", description = "HR pipeline stages and analytics from match data")
@RestController
public class PipelineAnalyticsController {

    private static final List<String> STAGES =
        List.of("APPLIED", "SCREENING", "SHORTLISTED", "INTERVIEW", "OFFER", "HIRED");
    private static final Set<String> ALL_STAGES =
        Set.of("APPLIED", "SCREENING", "SHORTLISTED", "INTERVIEW", "OFFER", "HIRED", "REJECTED", "WITHDRAWN");

    private final JobCandidateMatchRepository repository;
    private final CandidateServiceClient candidateClient;
    private final String geminiApiKey;

    public PipelineAnalyticsController(
        JobCandidateMatchRepository repository,
        CandidateServiceClient candidateClient,
        @Value("${GEMINI_API_KEY:}") String geminiApiKey) {
        this.repository = repository;
        this.candidateClient = candidateClient;
        this.geminiApiKey = geminiApiKey;
    }

    public record PipelineEntryResponse(
        UUID id, UUID jobId, UUID candidateId, String candidateName,
        String jobTitle, String stage, int score, Instant updatedAt, String matchOrigin) {
    }

    public record MoveRequest(String stage) {
    }

    public record FunnelEntry(String stage, long count) {
    }

    public record ActivityEntry(String label, long value) {
    }

    public record SkillEntry(String skill, long count) {
    }

    public record AnalyticsResponse(
        long totalJobs, long openJobs, long totalCandidates, double avgMatchScore,
        long shortlisted, long hires, List<FunnelEntry> funnel,
        List<ActivityEntry> activity, List<SkillEntry> topSkills, String aiProvider) {
    }

    @GetMapping("/pipeline")
    public List<PipelineEntryResponse> pipeline() {
        Map<UUID, String> names = candidateNames();
        // Suggested (ranked, never applied) candidates are not in the pipeline.
        return repository.findByMatchOrigin(MatchOrigin.APPLIED).stream()
            .sorted(Comparator.comparingInt(JobCandidateMatch::getScore).reversed())
            .map(m -> toEntry(m, names))
            .toList();
    }

    @Transactional
    @PatchMapping("/pipeline/{entryId}")
    public PipelineEntryResponse move(@PathVariable UUID entryId, @RequestBody MoveRequest request) {
        if (request.stage() == null || !ALL_STAGES.contains(request.stage())) {
            throw new IllegalArgumentException("Unknown pipeline stage: " + request.stage());
        }
        JobCandidateMatch match = repository.findById(entryId)
            .orElseThrow(() -> new NotFoundException("Pipeline entry not found: " + entryId));
        if (match.getMatchOrigin() != MatchOrigin.APPLIED) {
            throw new IllegalArgumentException(
                "Suggested candidates are not in the pipeline until they apply");
        }
        match.setPipelineStage(request.stage());
        repository.save(match);
        return toEntry(match, candidateNames());
    }

    @GetMapping("/analytics")
    public AnalyticsResponse analytics() {
        // Analytics describe the applicant funnel only, not ranked suggestions.
        List<JobCandidateMatch> matches = repository.findByMatchOrigin(MatchOrigin.APPLIED);
        long totalJobs = matches.stream().map(JobCandidateMatch::getJobId).distinct().count();
        long totalCandidates = matches.stream().map(JobCandidateMatch::getCandidateId).distinct().count();
        double avg = matches.isEmpty() ? 0
            : Math.round(matches.stream().mapToInt(JobCandidateMatch::getScore).average().orElse(0) * 10.0) / 10.0;
        long shortlisted = matches.stream()
            .filter(m -> STAGES.indexOf(m.getPipelineStage()) >= STAGES.indexOf("SHORTLISTED"))
            .count();
        long hires = matches.stream().filter(m -> "HIRED".equals(m.getPipelineStage())).count();

        List<FunnelEntry> funnel = STAGES.stream()
            .map(stage -> new FunnelEntry(stage,
                matches.stream().filter(m -> stage.equals(m.getPipelineStage())).count()))
            .toList();

        ZoneId zone = ZoneId.systemDefault();
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("EEE");
        List<ActivityEntry> activity = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate day = LocalDate.now(zone).minusDays(i);
            long count = matches.stream()
                .filter(m -> m.getCreatedAt() != null
                    && LocalDate.ofInstant(m.getCreatedAt(), zone).equals(day))
                .count();
            activity.add(new ActivityEntry(day.format(fmt), count));
        }

        Map<String, Long> skillCounts = new HashMap<>();
        for (JobCandidateMatch m : matches) {
            Object skills = m.getStructuredJd() != null ? m.getStructuredJd().get("skills") : null;
            if (skills instanceof List<?> list) {
                for (Object s : list) {
                    if (s != null && !s.toString().isBlank()) {
                        skillCounts.merge(s.toString().trim(), 1L, Long::sum);
                    }
                }
            }
        }
        List<SkillEntry> topSkills = skillCounts.entrySet().stream()
            .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
            .limit(8)
            .map(e -> new SkillEntry(e.getKey(), e.getValue()))
            .toList();

        return new AnalyticsResponse(
            totalJobs, totalJobs, totalCandidates, avg, shortlisted, hires,
            funnel, activity, topSkills,
            geminiApiKey != null && !geminiApiKey.isBlank() ? "GEMINI" : "LOCAL_FALLBACK");
    }

    private PipelineEntryResponse toEntry(JobCandidateMatch m, Map<UUID, String> names) {
        String title = "Role";
        if (m.getStructuredJd() != null && m.getStructuredJd().get("title") != null) {
            title = m.getStructuredJd().get("title").toString();
        }
        return new PipelineEntryResponse(
            m.getId(), m.getJobId(), m.getCandidateId(),
            names.getOrDefault(m.getCandidateId(), "Candidate"),
            title, m.getPipelineStage(), m.getScore(), m.getUpdatedAt(),
            m.getMatchOrigin().name());
    }

    private Map<UUID, String> candidateNames() {
        try {
            return candidateClient.listAll().stream()
                .filter(c -> c.id() != null && c.name() != null)
                .collect(Collectors.toMap(CandidateSummary::id, CandidateSummary::name, (a, b) -> a, LinkedHashMap::new));
        } catch (Exception e) {
            return Map.of();
        }
    }
}
