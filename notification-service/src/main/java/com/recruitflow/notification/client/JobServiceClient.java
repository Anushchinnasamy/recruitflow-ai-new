package com.recruitflow.notification.client;

import com.recruitflow.common.exception.NotFoundException;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/** A sync query (design doc section 3's rule) - resolving job title + the sendRejectionEmails toggle before building an email. */
@Component
public class JobServiceClient {

    private final RestClient restClient;

    public JobServiceClient(@Qualifier("jobServiceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public JobSummary getJob(UUID jobId) {
        try {
            JobSummary summary = restClient.get()
                .uri("/jobs/{id}", jobId)
                .retrieve()
                .body(JobSummary.class);
            if (summary == null) {
                throw new NotFoundException("Job not found: " + jobId);
            }
            return summary;
        } catch (HttpClientErrorException.NotFound e) {
            throw new NotFoundException("Job not found: " + jobId);
        }
    }
}
