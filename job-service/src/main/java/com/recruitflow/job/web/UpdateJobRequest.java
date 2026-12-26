package com.recruitflow.job.web;

import com.recruitflow.job.JobStatus;
import java.util.Map;

/** Partial update: null fields are left unchanged (salary included). */
public record UpdateJobRequest(
    String rawJd, Integer candidateThreshold, Boolean sendRejectionEmails,
    Map<String, Object> structured, JobStatus status,
    Long salaryMin, Long salaryMax, String salaryCurrency,
    Long salaryFixed, Long salaryVariable, String benefits, Boolean salaryDisclosed) {
}
