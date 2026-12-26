package com.recruitflow.candidate.portal;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;

/** yearsExp accepts a number or numeric string from the portal form. */
public record UpdateProfileRequest(
    String name,
    String phone,
    String location,
    @JsonAlias("current_role") String currentRole,
    @JsonAlias("years_exp") JsonNode yearsExp,
    List<String> skills,
    String summary,
    String linkedin,
    String github,
    /** Job-alert / invitation opt-in; null = unchanged, default true. */
    @JsonAlias("job_alerts_opt_in") Boolean jobAlertsOptIn
) {
}
