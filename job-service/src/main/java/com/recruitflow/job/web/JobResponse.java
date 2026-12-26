package com.recruitflow.job.web;

import com.recruitflow.job.Job;
import com.recruitflow.job.JobStatus;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record JobResponse(
    UUID id,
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

    public static JobResponse from(Job job) {
        return new JobResponse(
            job.getId(),
            job.getRawJd(),
            job.getStructured(),
            job.getStatus(),
            job.getCandidateThreshold(),
            job.isSendRejectionEmails(),
            job.getSalaryMin(),
            job.getSalaryMax(),
            job.getSalaryCurrency(),
            job.getSalaryFixed(),
            job.getSalaryVariable(),
            job.getBenefits(),
            job.isSalaryDisclosed(),
            job.getCreatedAt(),
            job.getUpdatedAt(),
            job.getFailureReason()
        );
    }
}
