package com.recruitflow.enrichment;

import com.recruitflow.enrichment.github.GitHubUserDetail;
import com.recruitflow.enrichment.mock.MockCandidate;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Normalizes both external sources into the same profile shape Candidate Service
 * expects (design doc Phase 6: "normalize into candidate schema"). GitHub profiles have
 * no years_exp/seniority - years_exp is approximated as GitHub account age, an honest
 * proxy for "years active in software," not real professional experience. Worth saying
 * out loud, same spirit as the CAREER_GAP approximation from Phase 5.
 */
@Component
public class CandidateNormalizer {

    public Map<String, Object> fromGitHub(GitHubUserDetail detail, String matchedSkill) {
        int accountAgeYears = detail.createdAt() != null
            ? Math.max(0, Period.between(
                detail.createdAt().atZone(ZoneOffset.UTC).toLocalDate(), LocalDate.now()).getYears())
            : 2;

        Map<String, Object> structured = new LinkedHashMap<>();
        structured.put("skills", List.of(capitalize(matchedSkill)));
        structured.put("years_exp", accountAgeYears);
        structured.put("seniority", seniorityFor(accountAgeYears));
        structured.put("location", detail.location() != null ? detail.location() : "");
        structured.put("current_role", detail.company() != null && !detail.company().isBlank()
            ? "Engineer at " + detail.company().trim() : "Software Engineer");

        String name = detail.name() != null && !detail.name().isBlank() ? detail.name() : detail.login();
        // GitHub profiles rarely expose a public email (privacy default) - a clearly
        // non-deliverable placeholder here is deliberate, not an oversight: the
        // Notification addendum requires GITHUB-sourced candidates never get a real
        // email anyway (no consent), so there's nothing to send to in the first place.
        String email = detail.email() != null && !detail.email().isBlank()
            ? detail.email() : detail.login() + "@github-sourced.invalid";

        return profile(name, email, "GITHUB", "github:" + detail.login(), structured);
    }

    public Map<String, Object> fromMock(MockCandidate mock) {
        return profile(mock.name(), mock.email(), "EXTERNAL_MOCK", "mock:" + mock.externalRef(), mock.structured());
    }

    private Map<String, Object> profile(
        String name, String email, String source, String externalRef, Map<String, Object> structured) {
        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("name", name);
        profile.put("email", email);
        profile.put("source", source);
        profile.put("externalRef", externalRef);
        profile.put("structured", structured);
        return profile;
    }

    private String seniorityFor(int years) {
        if (years < 2) {
            return "JUNIOR";
        }
        if (years < 5) {
            return "MID";
        }
        if (years < 9) {
            return "SENIOR";
        }
        if (years < 13) {
            return "STAFF";
        }
        return "PRINCIPAL";
    }

    private String capitalize(String s) {
        if (s == null || s.isEmpty()) {
            return s;
        }
        return Character.toUpperCase(s.charAt(0)) + s.substring(1).toLowerCase(Locale.ROOT);
    }
}
