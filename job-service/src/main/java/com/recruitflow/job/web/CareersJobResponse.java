package com.recruitflow.job.web;

import com.recruitflow.job.Job;
import com.recruitflow.job.JobStatus;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Public careers view: flattened title/location/skills for the portal UI plus the
 *  raw JD and full structured extraction for anything that wants them. */
public record CareersJobResponse(
    UUID id,
    String title,
    String location,
    List<String> skills,
    Double yearsExp,
    String seniority,
    String description,
    String rawJd,
    Map<String, Object> structured,
    JobStatus status,
    int candidateThreshold,
    boolean sendRejectionEmails,
    Long salaryMin,
    Long salaryMax,
    String salaryCurrency,
    Long salaryFixed,
    Long salaryVariable,
    String benefits,
    boolean salaryDisclosed,
    Instant createdAt,
    Instant updatedAt,
    String failureReason
) {

    @SuppressWarnings("unchecked")
    public static CareersJobResponse from(Job job) {
        Map<String, Object> s = job.getStructured() != null ? job.getStructured() : Map.of();
        List<String> skills = s.get("skills") instanceof List<?> list
            ? list.stream().map(String::valueOf).toList() : List.of();
        Double years = s.get("years_exp") instanceof Number n ? n.doubleValue() : null;
        // Undisclosed salary: amounts never leave the building on the public
        // careers view (benefits are not an amount, so they stay visible).
        boolean disclosed = job.isSalaryDisclosed();
        return new CareersJobResponse(
            job.getId(),
            str(s.get("title"), "Untitled role"),
            str(s.get("location"), ""),
            skills,
            years,
            str(s.get("seniority"), null),
            job.getRawJd(),
            job.getRawJd(),
            s,
            job.getStatus(),
            job.getCandidateThreshold(),
            job.isSendRejectionEmails(),
            disclosed ? job.getSalaryMin() : null,
            disclosed ? job.getSalaryMax() : null,
            job.getSalaryCurrency(),
            disclosed ? job.getSalaryFixed() : null,
            disclosed ? job.getSalaryVariable() : null,
            job.getBenefits(),
            disclosed,
            job.getCreatedAt(),
            job.getUpdatedAt(),
            job.getFailureReason());
    }

    private static String str(Object value, String fallback) {
        return value != null && !value.toString().isBlank() ? value.toString() : fallback;
    }
}
