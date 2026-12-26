package com.recruitflow.job.web;

import com.recruitflow.common.exception.NotFoundException;
import com.recruitflow.job.Job;
import com.recruitflow.job.JobRepository;
import com.recruitflow.job.JobStatus;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Public careers portal (no auth): only READY jobs are listed or readable. */
@Tag(name = "Careers", description = "Public job listings for the candidate portal")
@RestController
@RequestMapping("/careers/jobs")
public class CareersController {

    private final JobRepository repository;

    public CareersController(JobRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<CareersJobResponse> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String location) {
        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        String loc = location == null ? "" : location.trim().toLowerCase(Locale.ROOT);
        return repository.findByStatusOrderByCreatedAtDesc(JobStatus.READY).stream()
            .map(CareersJobResponse::from)
            .filter(job -> loc.isEmpty()
                || job.location().toLowerCase(Locale.ROOT).contains(loc))
            .filter(job -> query.isEmpty() || haystack(job).contains(query))
            .toList();
    }

    @GetMapping("/{id}")
    public CareersJobResponse get(@PathVariable UUID id) {
        Job job = repository.findById(id)
            .filter(j -> j.getStatus() == JobStatus.READY)
            .orElseThrow(() -> new NotFoundException("Job not found: " + id));
        return CareersJobResponse.from(job);
    }

    private String haystack(CareersJobResponse job) {
        return (job.title() + " " + job.location() + " " + String.join(" ", job.skills())
            + " " + (job.seniority() == null ? "" : job.seniority()) + " " + job.rawJd())
            .toLowerCase(Locale.ROOT);
    }
}
