package com.recruitflow.matching;

import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Turns a candidate's structured profile (skills[], years_exp, seniority, location,
 * current_role - see Candidate Service's schema) into a natural-language sentence to
 * embed. Deliberately template-based, not an LLM call: this is a fixed, deterministic
 * shape, not something that benefits from generation - save the LLM calls for where
 * they're actually doing something (JD parsing, scoring).
 */
@Component
public class CandidateTextFormatter {

    public String toEmbeddableText(Map<String, Object> structured) {
        if (structured == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();

        Object seniority = structured.get("seniority");
        Object role = structured.get("current_role");
        if (seniority != null || role != null) {
            sb.append(str(seniority)).append(' ').append(str(role)).append(". ");
        }

        Object yearsExp = structured.get("years_exp");
        if (yearsExp != null) {
            sb.append(yearsExp).append(" years of experience. ");
        }

        Object skills = structured.get("skills");
        if (skills instanceof List<?> skillList && !skillList.isEmpty()) {
            sb.append("Skills: ").append(String.join(", ", skillList.stream().map(this::str).toList())).append(". ");
        }

        Object location = structured.get("location");
        if (location != null) {
            sb.append("Location: ").append(location).append('.');
        }

        return sb.toString().trim();
    }

    private String str(Object value) {
        return value == null ? "" : value.toString();
    }
}
