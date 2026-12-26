package com.recruitflow.matching.ranking;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Deterministic rules layered on top of the AI's score (design doc Phase 5). These never
 * call the LLM - the whole point is a second, auditable check that doesn't depend on the
 * model getting judgment calls right, only on the raw score/profile data being correct.
 *
 * CAREER_GAP is an honest approximation: the candidate schema (Candidate Service) tracks
 * years_exp/seniority/current_role, not an employment history with dates, so there's no
 * way to detect an actual gap year. This flags an internal-consistency mismatch instead
 * (claimed seniority far outpacing claimed years of experience) - a real signal, just not
 * literally "gap in employment," and worth saying so out loud rather than pretending
 * otherwise.
 */
@Component
public class ExceptionRuleEngine {

    private static final Map<String, Integer> SENIORITY_RANK = Map.of(
        "JUNIOR", 1, "MID", 2, "SENIOR", 3, "STAFF", 4, "PRINCIPAL", 5
    );

    public List<String> evaluate(
        Map<String, Object> jdStructured, Map<String, Object> candidateStructured,
        int score, double batchMean, double batchStdDev, int batchSize) {

        List<String> reasons = new ArrayList<>();

        if (isOverqualified(jdStructured, candidateStructured)) {
            reasons.add("OVERQUALIFIED");
        }
        if (hasSkillGap(jdStructured, candidateStructured)) {
            reasons.add("SKILL_GAP");
        }
        if (hasCareerGapSignal(candidateStructured)) {
            reasons.add("CAREER_GAP");
        }
        if (isScoreOutlier(score, batchMean, batchStdDev, batchSize)) {
            reasons.add("SCORE_OUTLIER");
        }
        if (isLocationMismatch(jdStructured, candidateStructured)) {
            reasons.add("LOCATION_MISMATCH");
        }

        return reasons;
    }

    public AiRecommendation recommend(List<String> exceptionReasons) {
        if (exceptionReasons.isEmpty()) {
            return AiRecommendation.PROCEED;
        }
        if (exceptionReasons.contains("SCORE_OUTLIER") || exceptionReasons.size() >= 2) {
            return AiRecommendation.NOT_RECOMMENDED;
        }
        return AiRecommendation.REVIEW_RECOMMENDED;
    }

    private boolean isOverqualified(Map<String, Object> jd, Map<String, Object> candidate) {
        double jdYears = number(jd.get("years_exp"));
        double candidateYears = number(candidate.get("years_exp"));
        int jdRank = seniorityRank(jd.get("seniority"));
        int candidateRank = seniorityRank(candidate.get("seniority"));

        return (candidateYears - jdYears >= 8) || (candidateRank - jdRank >= 2);
    }

    private boolean hasSkillGap(Map<String, Object> jd, Map<String, Object> candidate) {
        Set<String> jdSkills = lowerSkillSet(jd.get("skills"));
        if (jdSkills.isEmpty()) {
            return false;
        }
        Set<String> candidateSkills = lowerSkillSet(candidate.get("skills"));
        long overlap = jdSkills.stream().filter(candidateSkills::contains).count();
        return overlap < Math.ceil(jdSkills.size() / 2.0);
    }

    private boolean hasCareerGapSignal(Map<String, Object> candidate) {
        int rank = seniorityRank(candidate.get("seniority"));
        double years = number(candidate.get("years_exp"));
        return rank >= SENIORITY_RANK.get("SENIOR") && years < 3;
    }

    private boolean isScoreOutlier(int score, double batchMean, double batchStdDev, int batchSize) {
        if (batchSize < 3 || batchStdDev < 0.01) {
            return false;
        }
        return score < batchMean - batchStdDev && score < 50;
    }

    private boolean isLocationMismatch(Map<String, Object> jd, Map<String, Object> candidate) {
        String jdLocation = str(jd.get("location")).toLowerCase(Locale.ROOT).trim();
        if (jdLocation.isBlank() || jdLocation.contains("remote")) {
            return false;
        }
        String candidateLocation = str(candidate.get("location")).toLowerCase(Locale.ROOT).trim();
        if (candidateLocation.isBlank()) {
            return false;
        }
        return !jdLocation.contains(candidateLocation) && !candidateLocation.contains(jdLocation);
    }

    private int seniorityRank(Object seniority) {
        return SENIORITY_RANK.getOrDefault(str(seniority).toUpperCase(Locale.ROOT), 0);
    }

    @SuppressWarnings("unchecked")
    private Set<String> lowerSkillSet(Object skills) {
        if (!(skills instanceof List<?> list)) {
            return Set.of();
        }
        return list.stream().map(s -> str(s).toLowerCase(Locale.ROOT)).collect(java.util.stream.Collectors.toSet());
    }

    private double number(Object value) {
        return value instanceof Number n ? n.doubleValue() : 0.0;
    }

    private String str(Object value) {
        return value == null ? "" : value.toString();
    }
}
