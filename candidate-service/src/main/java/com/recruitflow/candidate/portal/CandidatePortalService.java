package com.recruitflow.candidate.portal;

import com.fasterxml.jackson.databind.JsonNode;
import com.recruitflow.candidate.Candidate;
import com.recruitflow.candidate.CandidateRepository;
import com.recruitflow.candidate.CandidateSource;
import com.recruitflow.candidate.application.ApplicationDtos.ApplicationResponse;
import com.recruitflow.candidate.application.ApplicationDtos.CreateApplicationRequest;
import com.recruitflow.candidate.application.ApplicationMessageRepository;
import com.recruitflow.candidate.application.ApplicationStatus;
import com.recruitflow.candidate.application.ApplicationTimeline;
import com.recruitflow.candidate.application.ApplicationTimelineRepository;
import com.recruitflow.candidate.application.JobApplication;
import com.recruitflow.candidate.application.JobApplicationRepository;
import com.recruitflow.candidate.client.PortalClients;
import com.recruitflow.candidate.invitation.InvitationService;
import com.recruitflow.candidate.event.CandidateEventPublisher;
import com.recruitflow.common.exception.NotFoundException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/**
 * Careers-portal domain logic. The candidate's profile lives on the Candidate record
 * (source=APPLICATION, externalRef=account email) so HR sees portal applicants in the
 * normal candidates list; profile fields + resume metadata/extracted skills live in
 * its structured jsonb (snake_case keys, matching the rest of the system).
 */
@Service
public class CandidatePortalService {

    private static final Logger log = LoggerFactory.getLogger(CandidatePortalService.class);
    private static final long MAX_RESUME_BYTES = 10L * 1024 * 1024;
    private static final List<String> SKILL_DICTIONARY = List.of(
        "Java", "Spring Boot", "Spring", "Microservices", "REST API", "Kafka", "Redis",
        "PostgreSQL", "MySQL", "SQL", "MongoDB", "Docker", "Kubernetes", "AWS", "Azure", "GCP",
        "React", "Angular", "Vue", "TypeScript", "JavaScript", "Node.js", "Python", "Go",
        "Machine Learning", "Deep Learning", "NLP", "LLM", "GenAI", "TensorFlow", "PyTorch",
        "Elasticsearch", "RabbitMQ", "GraphQL", "Git", "CI/CD", "Jenkins", "Linux",
        "Hibernate", "JPA", "JUnit", "Maven", "Gradle", "HTML", "CSS", "Tailwind",
        "Django", "Flask", "FastAPI", ".NET", "C#", "PHP", "Laravel", "Android", "iOS",
        "Flutter", "React Native", "Spark", "Hadoop", "Airflow", "Tableau", "Power BI",
        "Selenium", "Playwright", "Cypress", "Terraform", "Ansible", "System Design",
        "Data Structures", "Algorithms", "OOP", "Agile", "Scrum");

    private final CandidateRepository candidateRepository;
    private final JobApplicationRepository applicationRepository;
    private final ApplicationTimelineRepository timelineRepository;
    private final ApplicationMessageRepository messageRepository;
    private final CandidateEventPublisher eventPublisher;
    private final PortalClients clients;
    private final ResumeTextExtractor resumeExtractor;
    private final InvitationService invitationService;

    public CandidatePortalService(CandidateRepository candidateRepository,
            JobApplicationRepository applicationRepository,
            ApplicationTimelineRepository timelineRepository,
            ApplicationMessageRepository messageRepository,
            CandidateEventPublisher eventPublisher,
            PortalClients clients,
            ResumeTextExtractor resumeExtractor,
            InvitationService invitationService) {
        this.candidateRepository = candidateRepository;
        this.applicationRepository = applicationRepository;
        this.timelineRepository = timelineRepository;
        this.messageRepository = messageRepository;
        this.eventPublisher = eventPublisher;
        this.clients = clients;
        this.resumeExtractor = resumeExtractor;
        this.invitationService = invitationService;
    }

    // ---------- profile ----------

    public CandidateProfileResponse getProfile(PortalIdentity identity) {
        return toProfile(ensureCandidate(identity));
    }

    public CandidateProfileResponse updateProfile(PortalIdentity identity, UpdateProfileRequest request) {
        Candidate candidate = ensureCandidate(identity);
        Map<String, Object> s = mutableStructured(candidate);
        if (request != null) {
            putIfPresent(s, "phone", request.phone());
            putIfPresent(s, "location", request.location());
            putIfPresent(s, "current_role", request.currentRole());
            putIfPresent(s, "summary", request.summary());
            putIfPresent(s, "linkedin", request.linkedin());
            putIfPresent(s, "github", request.github());
            Double years = parseDouble(request.yearsExp());
            if (years != null) {
                s.put("years_exp", years);
                s.put("seniority", seniorityFor(years));
            }
            if (request.skills() != null) {
                s.put("skills", cleanSkills(request.skills()));
            }
            if (request.jobAlertsOptIn() != null) {
                s.put("jobAlertsOptIn", request.jobAlertsOptIn());
            }
        }
        String name = request != null && request.name() != null && !request.name().isBlank()
            ? request.name().trim() : candidate.getName();
        candidate.update(name, candidate.getEmail(), s);
        candidateRepository.save(candidate);
        publishUpdatedQuietly(candidate);
        return toProfile(candidate);
    }

    public CandidateProfileResponse uploadResume(PortalIdentity identity, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Resume file is required");
        }
        if (file.getSize() > MAX_RESUME_BYTES) {
            throw new IllegalArgumentException("Resume file must be 10 MB or smaller");
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception e) {
            throw new IllegalArgumentException("Could not read uploaded resume");
        }
        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "resume";
        String text = resumeExtractor.extract(fileName, bytes);

        Candidate candidate = ensureCandidate(identity);
        Map<String, Object> s = mutableStructured(candidate);
        String provider = "deterministic-fallback";
        Map<String, Object> parsed = Map.of();
        if (!text.isBlank()) {
            var aiResult = clients.aiCompleteJson(resumePrompt(text));
            if (aiResult.isPresent()) {
                parsed = new LinkedHashMap<>(aiResult.get());
                provider = String.valueOf(parsed.getOrDefault("_aiProvider", "ai-service"));
            }
        }
        mergeResumeData(s, parsed, text);
        deterministicResumeFallbacks(s, text);
        s.put("resume_file_name", fileName);
        s.put("resume_uploaded_at", Instant.now().toString());
        s.put("ai_provider", provider);
        if (!text.isBlank()) {
            s.put("resume_text", text.length() > 12000 ? text.substring(0, 12000) : text);
        }
        candidate.update(candidate.getName(), candidate.getEmail(), s);
        candidateRepository.save(candidate);
        publishUpdatedQuietly(candidate);
        return toProfile(candidate);
    }

    public CandidateProfileResponse deleteResume(PortalIdentity identity) {
        Candidate candidate = ensureCandidate(identity);
        Map<String, Object> s = mutableStructured(candidate);
        s.remove("resume_file_name");
        s.remove("resume_uploaded_at");
        s.remove("resume_text");
        s.remove("ai_provider");
        s.remove("extraction");
        candidate.update(candidate.getName(), candidate.getEmail(), s);
        candidateRepository.save(candidate);
        publishUpdatedQuietly(candidate);
        return toProfile(candidate);
    }

    private void mergeResumeData(Map<String, Object> s, Map<String, Object> parsed, String text) {
        List<String> skills = new LinkedHashSet<>(stringList(s.get("skills"))).stream()
            .collect(java.util.stream.Collectors.toCollection(ArrayList::new));
        List<String> extracted = new ArrayList<>(stringList(parsed.get("skills")));
        if (!text.isBlank()) {
            for (String skill : dictionarySkills(text)) {
                if (extracted.stream().noneMatch(e -> e.equalsIgnoreCase(skill))) {
                    extracted.add(skill);
                }
            }
        }
        for (String skill : extracted) {
            if (skills.stream().noneMatch(existing -> existing.equalsIgnoreCase(skill))) {
                skills.add(skill);
            }
        }
        if (!skills.isEmpty()) {
            s.put("skills", skills);
        }
        Double years = numberOrNull(parsed.get("experienceYears"));
        if (years == null) years = numberOrNull(parsed.get("years_exp"));
        if (years == null) {
            years = extractYears(text);
        }
        if (years != null && years > 0) {
            s.put("years_exp", years);
            s.put("seniority", seniorityFor(years));
        }
        mergeText(s, "current_role", firstText(parsed, "currentRole", "current_role", "title"));
        mergeText(s, "email", firstText(parsed, "email"));
        if (!stringList(parsed.get("education")).isEmpty()) s.put("education", stringList(parsed.get("education")));
        if (!stringList(parsed.get("companies")).isEmpty()) s.put("companies", stringList(parsed.get("companies")));
        mergeText(s, "location", firstText(parsed, "location"));
        mergeText(s, "summary", firstText(parsed, "summary"));
        mergeText(s, "phone", firstText(parsed, "phone"));
        mergeText(s, "linkedin", firstText(parsed, "linkedin"));
        mergeText(s, "github", firstText(parsed, "github"));
        if (isBlank(s.get("current_role"))) {
            for (String role : List.of("Senior Software Engineer", "Software Development Engineer",
                    "Software Engineer", "Backend Engineer", "Frontend Engineer", "Full-Stack Developer",
                    "Full Stack Developer", "AI Engineer", "GenAI Engineer", "Machine Learning Engineer",
                    "Data Engineer", "DevOps Engineer", "Java Developer", "Python Developer",
                    "React Developer", "Product Manager", "Business Analyst")) {
                if (text.toLowerCase(Locale.ROOT).contains(role.toLowerCase(Locale.ROOT))) {
                    s.put("current_role", role);
                    break;
                }
            }
        }
        if (isBlank(s.get("location"))) {
            for (String city : List.of("Chennai", "Bengaluru", "Bangalore", "Hyderabad", "Mumbai",
                    "Pune", "Delhi", "Gurugram", "Noida", "Kolkata", "Ahmedabad", "Kochi",
                    "Coimbatore", "Madurai", "Visakhapatnam", "Jaipur", "Remote")) {
                if (Pattern.compile("\\b" + city + "\\b", Pattern.CASE_INSENSITIVE).matcher(text).find()) {
                    s.put("location", city.equals("Bangalore") ? "Bengaluru" : city);
                    break;
                }
            }
        }
        if (isBlank(s.get("summary"))) {
            Matcher summary = Pattern.compile(
                "(?:professional summary|summary|about me|objective)\\s*[:\\-]?\\s*\\n?([\\s\\S]{40,600}?)(?=\\n\\s*(?:skills|technical skills|experience|work experience|education|projects)\\b|\\n\\n|$)",
                Pattern.CASE_INSENSITIVE).matcher(text);
            if (summary.find()) {
                s.put("summary", summary.group(1).replaceAll("\\s+", " ").trim());
            } else {
                for (String line : text.split("\\R")) {
                    String t = line.trim();
                    if (t.length() >= 70 && t.length() <= 420
                            && Pattern.compile("engineer|developer|experience|building|skilled", Pattern.CASE_INSENSITIVE).matcher(t).find()) {
                        s.put("summary", t);
                        break;
                    }
                }
            }
        }
        if (isBlank(s.get("phone"))) {
            Matcher phone = Pattern.compile("(\\+?\\d[\\d\\s\\-()]{8,}\\d)").matcher(text);
            if (phone.find()) {
                s.put("phone", phone.group(1).trim());
            }
        }
        if (isBlank(s.get("linkedin"))) {
            Matcher m = Pattern.compile("(https?://)?(www\\.)?linkedin\\.com/[^\\s)]+").matcher(text);
            if (m.find()) {
                s.put("linkedin", m.group().startsWith("http") ? m.group() : "https://" + m.group());
            }
        }
        if (isBlank(s.get("github"))) {
            Matcher m = Pattern.compile("(https?://)?(www\\.)?github\\.com/[^\\s)]+").matcher(text);
            if (m.find()) {
                s.put("github", m.group().startsWith("http") ? m.group() : "https://" + m.group());
            }
        }
    }

    private void deterministicResumeFallbacks(Map<String, Object> s, String text) {
        if (isBlank(s.get("email"))) {
            Matcher m = Pattern.compile("[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}", Pattern.CASE_INSENSITIVE).matcher(text);
            if (m.find()) s.put("email", m.group().toLowerCase(Locale.ROOT));
        }
        if (stringList(s.get("education")).isEmpty()) {
            Matcher m = Pattern.compile("(?is)\\bEDUCATION\\b\\s*(.+?)(?=\\n\\s*(?:CERTIFICATIONS|AWARDS|PROJECTS|EXPERIENCE)\\b|$)").matcher(text);
            if (m.find()) s.put("education", List.of(m.group(1).replaceAll("\\s+", " ").trim()));
        }
        if (stringList(s.get("companies")).isEmpty()) {
            Matcher m = Pattern.compile("(?m)^[^\\n—-]{2,80}\\s*[—-]\\s*([A-Z][A-Za-z0-9& .'-]{2,70})$").matcher(text);
            List<String> companies = new ArrayList<>();
            while (m.find()) if (!companies.contains(m.group(1).trim())) companies.add(m.group(1).trim());
            if (!companies.isEmpty()) s.put("companies", companies);
        }
    }

    private String resumePrompt(String text) {
        String body = text.length() > 9000 ? text.substring(0, 9000) : text;
        return """
            You are extracting structured data from a candidate resume. Return ONLY a
            single JSON object matching the response schema, temperature 0, no markdown.
            Fields: name, email, phone, location, currentRole, experienceYears (number),
            skills (every skill explicitly listed, canonical names), summary (full profile summary),
            linkedin, github, education (array), companies (array of employers).
            Extract only values present in the resume; use "" / 0 / [] when absent. Never invent.
            Resume:
            ---
            %s
            ---
            """.formatted(body);
    }

    // ---------- applications (candidate) ----------

    public ApplicationResponse apply(PortalIdentity identity, CreateApplicationRequest request) {
        if (request == null || request.jobId() == null) {
            throw new IllegalArgumentException("jobId is required");
        }
        if (applicationRepository.existsByCandidateEmailAndJobId(identity.email(), request.jobId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "You have already applied to this job");
        }
        PortalClients.JobSummary job = clients.getJob(request.jobId());
        if (!"READY".equalsIgnoreCase(job.status())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "This job is not open for applications");
        }

        Candidate candidate = ensureCandidate(identity);
        Map<String, Object> s = mutableStructured(candidate);
        if (request.phone() != null && !request.phone().isBlank()) {
            s.put("phone", request.phone().trim());
            candidate.update(candidate.getName(), candidate.getEmail(), s);
            candidateRepository.save(candidate);
            publishUpdatedQuietly(candidate);
        }

        Score score = scoreApplication(job, candidate);
        JobApplication application = new JobApplication(
            job.id(), job.title(), candidate.getId(), identity.userId(),
            candidate.getName(), identity.email(), score.value(), score.reasoning(),
            score.concerns(), score.provider(), request.coverLetter(),
            firstNonBlank(request.phone(), str(s.get("phone"))),
            nodeText(request.noticePeriod()), nodeText(request.currentCtc()),
            nodeText(request.expectedCtc()), str(s.get("resume_file_name")));
        applicationRepository.save(application);
        timelineRepository.save(new ApplicationTimeline(
            application.getId(), ApplicationStatus.APPLIED, "Application submitted"));
        // Convert any outstanding invitation for this job (HR conversion stats).
        invitationService.markApplied(job.id(), candidate.getId(), identity.email());

        // Appear in the HR job pipeline/matches and notify HR (best-effort: the
        // application itself is already durably saved either way).
        clients.syncApplicationMatch(job.id(), candidate.getId(), score.value(),
            score.reasoning(), score.concerns(), job.structured());
        clients.notifyHrApplication(job.id(), job.title(), candidate.getName(),
            identity.email(), application.getId(), score.value());

        return toResponse(application, false);
    }

    public List<ApplicationResponse> myApplications(PortalIdentity identity) {
        return toResponses(applicationRepository
            .findByCandidateEmailOrderByAppliedAtDesc(identity.email()), false);
    }

    public ApplicationResponse withdraw(PortalIdentity identity, UUID applicationId) {
        JobApplication application = applicationRepository.findById(applicationId)
            .filter(a -> a.getCandidateEmail().equals(identity.email()))
            .orElseThrow(() -> new NotFoundException("Application not found: " + applicationId));
        if (application.getStatus() == ApplicationStatus.WITHDRAWN
                || application.getStatus() == ApplicationStatus.HIRED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Application in status " + application.getStatus() + " cannot be withdrawn");
        }
        application.changeStatus(ApplicationStatus.WITHDRAWN);
        applicationRepository.save(application);
        timelineRepository.save(new ApplicationTimeline(
            application.getId(), ApplicationStatus.WITHDRAWN, "Withdrawn by candidate"));
        return toResponse(application, false);
    }

    // ---------- applications (HR) ----------

    public List<ApplicationResponse> hrApplications(UUID jobId) {
        return toResponses(jobId != null
            ? applicationRepository.findByJobIdOrderByAppliedAtDesc(jobId)
            : applicationRepository.findAllByOrderByAppliedAtDesc(), true);
    }

    public ApplicationResponse updateStatus(UUID applicationId, String status, String note) {
        ApplicationStatus parsed;
        try {
            parsed = ApplicationStatus.valueOf(status == null ? "" : status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException(
                "status must be one of APPLIED, SCREENING, SHORTLISTED, INTERVIEW, OFFER, HIRED, REJECTED, WITHDRAWN");
        }
        JobApplication application = applicationRepository.findById(applicationId)
            .orElseThrow(() -> new NotFoundException("Application not found: " + applicationId));
        application.changeStatus(parsed);
        applicationRepository.save(application);
        timelineRepository.save(new ApplicationTimeline(application.getId(), parsed,
            note != null && !note.isBlank() ? note.trim() : "Status updated to " + parsed.name()));
        return toResponse(application, true);
    }

    // ---------- scoring ----------

    private record Score(int value, String reasoning, List<String> concerns, String provider) {
    }

    private Score scoreApplication(PortalClients.JobSummary job, Candidate candidate) {
        Map<String, Object> s = candidate.getStructured() != null ? candidate.getStructured() : Map.of();
        String prompt = """
            You are scoring how well a candidate fits a job. Return ONLY a single JSON
            object - no markdown, no explanation - with exactly these keys:
            "score" (integer 0-100), "reasoning" (string, 2-3 sentences),
            "concerns" (array of short strings).
            Job:
            Title: %s
            Structured requirements: %s
            Description: %s
            Candidate:
            Name: %s
            Skills: %s
            Years of experience: %s
            Current role: %s
            Location: %s
            Summary: %s
            Resume excerpt: %s
            """.formatted(job.title(), String.valueOf(job.structured()),
            truncate(job.rawJd(), 2500), candidate.getName(),
            String.join(", ", stringList(s.get("skills"))),
            String.valueOf(s.getOrDefault("years_exp", "")),
            str(s.get("current_role")), str(s.get("location")), str(s.get("summary")),
            truncate(str(s.get("resume_text")), 3000));

        var aiResult = clients.aiCompleteJson(prompt);
        if (aiResult.isPresent()) {
            Map<String, Object> result = aiResult.get();
            Double rawScore = numberOrNull(result.get("score"));
            if (rawScore != null) {
                int value = Math.max(0, Math.min(100, (int) Math.round(rawScore)));
                String reasoning = firstText(result, "reasoning");
                return new Score(value,
                    reasoning != null ? reasoning : "AI match assessment completed.",
                    stringList(result.get("concerns")),
                    String.valueOf(result.getOrDefault("_aiProvider", "ai-service")));
            }
        }
        return deterministicScore(job, s);
    }

    private Score deterministicScore(PortalClients.JobSummary job, Map<String, Object> s) {
        List<String> jobSkills = job.structured() != null
            ? stringList(job.structured().get("skills")) : List.of();
        if (jobSkills.isEmpty()) {
            jobSkills = dictionarySkills(job.rawJd() != null ? job.rawJd() : "");
        }
        Set<String> candidateSkills = new LinkedHashSet<>();
        stringList(s.get("skills")).forEach(skill -> candidateSkills.add(skill.toLowerCase(Locale.ROOT)));
        dictionarySkills(str(s.get("resume_text")))
            .forEach(skill -> candidateSkills.add(skill.toLowerCase(Locale.ROOT)));
        List<String> matched = jobSkills.stream()
            .filter(skill -> candidateSkills.contains(skill.toLowerCase(Locale.ROOT))).toList();
        List<String> missing = jobSkills.stream()
            .filter(skill -> !candidateSkills.contains(skill.toLowerCase(Locale.ROOT))).toList();
        double ratio = jobSkills.isEmpty() ? 0.5 : (double) matched.size() / jobSkills.size();
        int value = Math.max(5, Math.min(97, (int) Math.round(30 + 60 * ratio)));
        String reasoning = matched.isEmpty()
            ? "Deterministic fallback scoring (AI service unavailable): limited direct skill overlap with the job requirements."
            : "Deterministic fallback scoring (AI service unavailable): matches "
                + String.join(", ", matched) + " from the job requirements.";
        List<String> concerns = missing.isEmpty() ? List.of()
            : List.of("Missing or unproven skills: " + String.join(", ", missing));
        return new Score(value, reasoning, concerns, "deterministic-fallback");
    }

    // ---------- helpers ----------

    private Candidate ensureCandidate(PortalIdentity identity) {
        return candidateRepository
            .findBySourceAndExternalRef(CandidateSource.APPLICATION, identity.email())
            .orElseGet(() -> {
                Map<String, Object> structured = new LinkedHashMap<>();
                structured.put("skills", List.of());
                structured.put("jobAlertsOptIn", true);
                Candidate created = new Candidate(
                    identity.name() != null && !identity.name().isBlank()
                        ? identity.name() : displayNameFromEmail(identity.email()),
                    identity.email(), CandidateSource.APPLICATION, identity.email(), structured);
                candidateRepository.save(created);
                try {
                    eventPublisher.publishCreated(created);
                } catch (Exception e) {
                    log.warn("candidate.created publish failed for {}: {}", identity.email(), e.toString());
                }
                return created;
            });
    }

    private void publishUpdatedQuietly(Candidate candidate) {
        try {
            eventPublisher.publishUpdated(candidate);
        } catch (Exception e) {
            log.warn("candidate.updated publish failed for {}: {}", candidate.getEmail(), e.toString());
        }
    }

    private CandidateProfileResponse toProfile(Candidate candidate) {
        Map<String, Object> s = candidate.getStructured() != null ? candidate.getStructured() : Map.of();
        Instant uploadedAt = null;
        String uploaded = str(s.get("resume_uploaded_at"));
        if (uploaded != null) {
            try {
                uploadedAt = Instant.parse(uploaded);
            } catch (Exception ignored) {
                // stored value is ours; ignore if ever malformed
            }
        }
        return new CandidateProfileResponse(
            candidate.getId(), candidate.getName(), candidate.getEmail(),
            str(s.get("phone")), str(s.get("location")), str(s.get("current_role")),
            numberOrNull(s.get("years_exp")), stringList(s.get("skills")),
            str(s.get("summary")), str(s.get("linkedin")), str(s.get("github")),
            str(s.get("resume_file_name")), uploadedAt, str(s.get("ai_provider")),
            stringList(s.get("education")), stringList(s.get("companies")),
            jobAlertsOptIn(s));
    }

    /** structured jobAlertsOptIn (or job_alerts_opt_in); absent = opted in (default true). */
    private boolean jobAlertsOptIn(Map<String, Object> s) {
        Object value = s.containsKey("jobAlertsOptIn") ? s.get("jobAlertsOptIn") : s.get("job_alerts_opt_in");
        if (value == null) {
            return true;
        }
        return value instanceof Boolean b ? b : !"false".equalsIgnoreCase(value.toString().trim());
    }

    /** hrViewer decides whose unread thread messages are counted. */
    private ApplicationResponse toResponse(JobApplication application, boolean hrViewer) {
        long unread = messageRepository.countByApplicationIdAndSenderRoleInAndReadAtIsNull(
            application.getId(), unreadSenderRoles(hrViewer));
        return ApplicationResponse.from(application,
            timelineRepository.findByApplicationIdOrderByCreatedAtAsc(application.getId()), unread);
    }

    private List<ApplicationResponse> toResponses(List<JobApplication> applications, boolean hrViewer) {
        if (applications.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<ApplicationTimeline>> byApplication = new LinkedHashMap<>();
        timelineRepository.findByApplicationIdInOrderByCreatedAtAsc(
                applications.stream().map(JobApplication::getId).toList())
            .forEach(entry -> byApplication
                .computeIfAbsent(entry.getApplicationId(), k -> new ArrayList<>()).add(entry));
        Map<UUID, Long> unreadByApplication = new LinkedHashMap<>();
        messageRepository.findByApplicationIdInAndSenderRoleInAndReadAtIsNull(
                applications.stream().map(JobApplication::getId).toList(),
                unreadSenderRoles(hrViewer))
            .forEach(m -> unreadByApplication.merge(m.getApplicationId(), 1L, Long::sum));
        return applications.stream()
            .map(a -> ApplicationResponse.from(a, byApplication.getOrDefault(a.getId(), List.of()),
                unreadByApplication.getOrDefault(a.getId(), 0L)))
            .toList();
    }

    private List<String> unreadSenderRoles(boolean hrViewer) {
        return hrViewer ? ApplicationInteractionService.CANDIDATE_SENDER_ROLES
            : ApplicationInteractionService.HR_SENDER_ROLES;
    }

    private Map<String, Object> mutableStructured(Candidate candidate) {
        return candidate.getStructured() != null
            ? new LinkedHashMap<>(candidate.getStructured()) : new LinkedHashMap<>();
    }

    private void putIfPresent(Map<String, Object> s, String key, String value) {
        if (value != null) {
            s.put(key, value.trim());
        }
    }

    private void mergeText(Map<String, Object> s, String key, String value) {
        if (value != null && !value.isBlank() && isBlank(s.get(key))) {
            s.put(key, value.trim());
        }
    }

    private boolean isBlank(Object value) {
        return value == null || value.toString().isBlank();
    }

    private String str(Object value) {
        return value != null && !value.toString().isBlank() ? value.toString() : null;
    }

    private String firstText(Map<String, Object> map, String... keys) {
        for (String key : keys) {
            String value = str(map.get(key));
            if (value != null) {
                return value;
            }
        }
        return null;
    }

    private String firstNonBlank(String a, String b) {
        return a != null && !a.isBlank() ? a.trim() : b;
    }

    private List<String> stringList(Object value) {
        if (value instanceof List<?> list) {
            return list.stream().map(String::valueOf).filter(v -> !v.isBlank()).toList();
        }
        if (value instanceof String text && !text.isBlank()) {
            return List.of(text.split("\\s*,\\s*"));
        }
        return List.of();
    }

    private List<String> cleanSkills(List<String> skills) {
        LinkedHashSet<String> cleaned = new LinkedHashSet<>();
        skills.forEach(skill -> {
            if (skill != null && !skill.isBlank()) {
                cleaned.add(skill.trim());
            }
        });
        return new ArrayList<>(cleaned);
    }

    private Double numberOrNull(Object value) {
        if (value instanceof Number n) {
            return n.doubleValue();
        }
        if (value instanceof String text) {
            try {
                return Double.parseDouble(text.trim());
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }

    private Double parseDouble(JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        if (node.isNumber()) {
            return node.doubleValue();
        }
        try {
            return Double.parseDouble(node.asText().trim());
        } catch (Exception e) {
            return null;
        }
    }

    private String nodeText(JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        String text = node.isTextual() ? node.asText() : node.toString();
        return text.isBlank() ? null : text.trim();
    }

    private List<String> dictionarySkills(String text) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        String lower = " " + text.toLowerCase(Locale.ROOT) + " ";
        List<String> found = new ArrayList<>();
        for (String skill : SKILL_DICTIONARY) {
            if (lower.contains(skill.toLowerCase(Locale.ROOT)) && !found.contains(skill)) {
                if (skill.equals("Spring") && found.contains("Spring Boot")) {
                    continue;
                }
                found.add(skill);
            }
        }
        return found;
    }

    private Double extractYears(String text) {
        if (text == null) {
            return null;
        }
        Matcher m = Pattern.compile("(\\d+(?:\\.\\d+)?)\\+?\\s*(?:years?|yrs?)\\b",
            Pattern.CASE_INSENSITIVE).matcher(text);
        return m.find() ? Double.parseDouble(m.group(1)) : null;
    }

    private String seniorityFor(double years) {
        if (years < 2) {
            return "JUNIOR";
        }
        if (years < 5) {
            return "MID";
        }
        if (years < 9) {
            return "SENIOR";
        }
        if (years < 13) {
            return "STAFF";
        }
        return "PRINCIPAL";
    }

    private String displayNameFromEmail(String email) {
        String local = email.split("@")[0].replaceAll("[._-]+", " ").trim();
        if (local.isBlank()) {
            return "Candidate";
        }
        StringBuilder sb = new StringBuilder();
        for (String part : local.split(" ")) {
            if (!part.isBlank()) {
                sb.append(Character.toUpperCase(part.charAt(0)))
                    .append(part.substring(1)).append(' ');
            }
        }
        return sb.toString().trim();
    }

    private String truncate(String text, int max) {
        if (text == null) {
            return "";
        }
        return text.length() > max ? text.substring(0, max) : text;
    }
}
