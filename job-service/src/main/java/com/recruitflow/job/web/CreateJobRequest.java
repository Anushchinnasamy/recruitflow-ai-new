package com.recruitflow.job.web;

/** Salary amounts are annual, whole currency units; salaryCurrency defaults to INR
 *  and salaryDisclosed to true when omitted. */
public record CreateJobRequest(
    String rawJd, Integer candidateThreshold, Boolean sendRejectionEmails,
    Long salaryMin, Long salaryMax, String salaryCurrency,
    Long salaryFixed, Long salaryVariable, String benefits, Boolean salaryDisclosed) {
}
