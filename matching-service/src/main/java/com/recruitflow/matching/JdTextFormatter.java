package com.recruitflow.matching;

import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Same idea as CandidateTextFormatter, kept as a separate class rather than a shared
 * abstraction: the two schemas are close (skills/years_exp/seniority/location) but not
 * identical (title vs current_role), and forcing one formatter to handle both would need
 * more branching than just having two small, obvious classes.
 */
@Component
public class JdTextFormatter {

    public String toEmbeddableText(Map<String, Object> structuredJd) {
        if (structuredJd == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();

        Object title = structuredJd.get("title");
        if (title != null) {
            sb.append(title).append(". ");
        }

        Object seniority = structuredJd.get("seniority");
        if (seniority != null) {
            sb.append(seniority).append(" level. ");
        }

        Object yearsExp = structuredJd.get("years_exp");
        if (yearsExp != null) {
            sb.append("Requires ").append(yearsExp).append(" years of experience. ");
        }

        Object skills = structuredJd.get("skills");
        if (skills instanceof List<?> skillList && !skillList.isEmpty()) {
            sb.append("Required skills: ")
                .append(String.join(", ", skillList.stream().map(this::str).toList()))
                .append(". ");
        }

        Object location = structuredJd.get("location");
        if (location != null) {
            sb.append("Location: ").append(location).append('.');
        }

        return sb.toString().trim();
    }

    private String str(Object value) {
        return value == null ? "" : value.toString();
    }
}
