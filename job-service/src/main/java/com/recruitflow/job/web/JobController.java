package com.recruitflow.job.web;

import com.recruitflow.common.web.PagedResult;
import com.recruitflow.job.JobService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.net.URI;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Job Service", description = "JD lifecycle - LLM-based structured extraction, publishes job.created")
@RestController
@RequestMapping("/jobs")
public class JobController {

    private final JobService jobService;

    public JobController(JobService jobService) {
        this.jobService = jobService;
    }

    /**
     * 202, not 200/201: by the time this returns, the JD *has* been parsed and saved
     * (that part is synchronous - AI Service is a "phone call," per design doc section
     * 3), but the job's overall workflow (matching/ranking) hasn't happened yet. 202
     * communicates "accepted, processing continues asynchronously," which is exactly
     * what status=PROCESSING on the response body also says.
     */
    @PreAuthorize("hasAnyRole('HR','ADMIN')")
    @PostMapping
    public ResponseEntity<JobResponse> create(@RequestBody CreateJobRequest request) {
        if (request.rawJd() == null || request.rawJd().isBlank()) {
            throw new IllegalArgumentException("rawJd must not be blank");
        }
        JobResponse created = jobService.create(request);
        return ResponseEntity.accepted()
            .location(URI.create("/jobs/" + created.id()))
            .body(created);
    }

    @GetMapping("/{id}")
    public JobResponse get(@PathVariable UUID id) {
        return jobService.get(id);
    }

    @GetMapping
    public PagedResult<JobResponse> list(@PageableDefault(size = 20) Pageable pageable) {
        return jobService.list(pageable);
    }

    @PreAuthorize("hasAnyRole('HR','ADMIN')")
    @PutMapping("/{id}")
    public JobResponse update(@PathVariable UUID id, @RequestBody UpdateJobRequest request) {
        return jobService.update(id, request);
    }

    @PreAuthorize("hasAnyRole('HR','ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        jobService.delete(id);
        return ResponseEntity.noContent().build();
    }

    /** Manual unstick action for a PROCESSING job that never resolved, or one Matching Service gave up on (FAILED). */
    @PreAuthorize("hasAnyRole('HR','ADMIN')")
    @PostMapping("/{id}/retry-ranking")
    public JobResponse retryRanking(@PathVariable UUID id) {
        return jobService.retryRanking(id);
    }
}
