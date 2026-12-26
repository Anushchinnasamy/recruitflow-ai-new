package com.recruitflow.job;

import com.recruitflow.common.exception.NotFoundException;
import com.recruitflow.common.transaction.AfterCommit;
import com.recruitflow.common.web.PagedResult;
import com.recruitflow.job.client.AiServiceClient;
import com.recruitflow.job.event.JobEventPublisher;
import com.recruitflow.job.web.CreateJobRequest;
import com.recruitflow.job.web.JobResponse;
import com.recruitflow.job.web.UpdateJobRequest;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JobService {

    private static final Logger log = LoggerFactory.getLogger(JobService.class);

    private final JobRepository repository;
    private final AiServiceClient aiServiceClient;
    private final JobEventPublisher eventPublisher;
    private final int defaultCandidateThreshold;

    public JobService(
        JobRepository repository,
        AiServiceClient aiServiceClient,
        JobEventPublisher eventPublisher,
        @Value("${job.default-candidate-threshold}") int defaultCandidateThreshold) {
        this.repository = repository;
        this.aiServiceClient = aiServiceClient;
        this.eventPublisher = eventPublisher;
        this.defaultCandidateThreshold = defaultCandidateThreshold;
    }

    @Transactional
    public JobResponse create(CreateJobRequest request) {
        // Fail fast on a bad salary band before paying for the AI JD parse.
        Job.validateSalary(request.salaryMin(), request.salaryMax(), request.salaryCurrency(),
            request.salaryFixed(), request.salaryVariable(), request.benefits());
        Map<String, Object> structured = aiServiceClient.completeJson(JdParsePrompt.build(request.rawJd()));
        int threshold = request.candidateThreshold() != null ? request.candidateThreshold() : defaultCandidateThreshold;
        boolean sendRejectionEmails = request.sendRejectionEmails() != null && request.sendRejectionEmails();

        Job job = new Job(request.rawJd(), structured, threshold, sendRejectionEmails);
        job.updateSalary(request.salaryMin(), request.salaryMax(), request.salaryCurrency(),
            request.salaryFixed(), request.salaryVariable(), request.benefits(),
            request.salaryDisclosed());
        repository.save(job);
        AfterCommit.run(() -> eventPublisher.publishCreated(job));

        log.info("job created id={} status=PROCESSING", job.getId());
        return JobResponse.from(job);
    }

    @Transactional(readOnly = true)
    public JobResponse get(UUID id) {
        return JobResponse.from(findOrThrow(id));
    }

    /**
     * Manual escape hatch for a job stuck in PROCESSING (e.g. the recoverable-but-never-
     * recovered case RankingFailureRecoverer now covers going forward) or explicitly
     * FAILED - re-publishes job.created exactly as if the job were brand new. READY/CLOSED
     * are rejected: re-ranking a job that already has a real shortlist would silently
     * overwrite it (RankingService.saveMatches deletes-then-reinserts by jobId), which
     * isn't what "retry" should mean once ranking actually succeeded once.
     */
    @Transactional
    public JobResponse retryRanking(UUID id) {
        Job job = findOrThrow(id);
        if (job.getStatus() != JobStatus.PROCESSING && job.getStatus() != JobStatus.FAILED) {
            throw new IllegalArgumentException(
                "Cannot retry ranking for a job in status " + job.getStatus() + " - only PROCESSING or FAILED jobs can be retried");
        }
        job.resetToProcessing();
        AfterCommit.run(() -> eventPublisher.publishCreated(job));
        log.info("job {} ranking retried - status reset to PROCESSING", job.getId());
        return JobResponse.from(job);
    }

    /** Newest first - a dashboard wants to see what was just posted, not page-1-of-oldest. */
    @Transactional(readOnly = true)
    public PagedResult<JobResponse> list(Pageable pageable) {
        Pageable sorted = pageable.getSort().isSorted()
            ? pageable
            : PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), Sort.by(Sort.Direction.DESC, "createdAt"));
        return PagedResult.from(repository.findAll(sorted), JobResponse::from);
    }

    @Transactional
    public JobResponse update(UUID id, UpdateJobRequest request) {
        Job job = findOrThrow(id);
        job.update(request.rawJd(), request.structured(), request.candidateThreshold(),
            request.sendRejectionEmails(), request.status());
        job.updateSalary(request.salaryMin(), request.salaryMax(), request.salaryCurrency(),
            request.salaryFixed(), request.salaryVariable(), request.benefits(),
            request.salaryDisclosed());
        return JobResponse.from(repository.save(job));
    }

    @Transactional
    public void delete(UUID id) {
        repository.delete(findOrThrow(id));
    }

    private Job findOrThrow(UUID id) {
        return repository.findById(id).orElseThrow(() -> new NotFoundException("Job not found: " + id));
    }
}
