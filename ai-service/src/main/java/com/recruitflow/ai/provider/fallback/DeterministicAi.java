package com.recruitflow.ai.provider.fallback;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Graceful no-key / provider-down fallback. Deterministic (same input -> same
 * output), no network: skill-dictionary extraction for JD/resume prompts,
 * skill-overlap scoring for ranking prompts, and hashed bag-of-words embeddings
 * (768-dim, L2-normalised) so vector search still ranks by real token overlap.
 * This is a fallback, not a model - responses say so in their reasoning text.
 */
public final class DeterministicAi {

    public static final int EMBEDDING_DIM = 768;

    private static final List<String> SKILLS = List.of(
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

    private DeterministicAi() {
    }

    public static List<String> extractSkills(String text) {
        String lower = " " + text.toLowerCase(Locale.ROOT) + " ";
        List<String> found = new ArrayList<>();
        for (String skill : SKILLS) {
            String needle = skill.toLowerCase(Locale.ROOT);
            if (lower.contains(needle) && !found.contains(skill)) {
                // Avoid double-counting "Spring" when "Spring Boot" already matched.
                if (skill.equals("Spring") && found.contains("Spring Boot")) {
                    continue;
                }
                found.add(skill);
            }
        }
        return found;
    }

    public static Map<String, Object> extractStructured(String prompt) {
        String body = afterMarker(prompt);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("title", extractTitle(body));
        out.put("skills", extractSkills(body));
        out.put("years_exp", extractYears(body));
        out.put("seniority", extractSeniority(body));
        out.put("location", extractLocation(body));
        return out;
    }

    public static Map<String, Object> score(String prompt) {
        String job = section(prompt, "Job:", "Candidate:");
        String candidate = section(prompt, "Candidate:", null);
        if (job.isBlank() || candidate.isBlank()) {
            job = prompt;
            candidate = prompt;
        }
        List<String> jobSkills = extractSkills(job);
        Set<String> candidateSkills = new LinkedHashSet<>(extractSkills(candidate));
        List<String> matched = jobSkills.stream().filter(candidateSkills::contains).toList();
        List<String> missing = jobSkills.stream().filter(s -> !candidateSkills.contains(s)).toList();

        double skillRatio = jobSkills.isEmpty() ? 0.5 : (double) matched.size() / jobSkills.size();
        double tokenRatio = tokenOverlap(job, candidate);
        int score = (int) Math.round(30 + 55 * skillRatio + 15 * tokenRatio);
        score = Math.max(5, Math.min(97, score));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("score", score);
        out.put("reasoning", matched.isEmpty()
            ? "Deterministic fallback scoring (no AI provider key configured): limited direct skill overlap with the job requirements."
            : "Deterministic fallback scoring (no AI provider key configured): matches "
                + String.join(", ", matched) + " from the job requirements.");
        out.put("concerns", missing.isEmpty() ? List.of()
            : List.of("Missing or unproven skills: " + String.join(", ", missing)));
        return out;
    }

    public static float[] embed(String text) {
        float[] vector = new float[EMBEDDING_DIM];
        if (text == null || text.isBlank()) {
            vector[0] = 1f;
            return vector;
        }
        for (String token : text.toLowerCase(Locale.ROOT).split("[^a-z0-9+#.]+")) {
            if (token.length() < 2) {
                continue;
            }
            int hash = token.hashCode();
            int index = Math.floorMod(hash, EMBEDDING_DIM);
            float sign = ((hash >>> 16) & 1) == 0 ? 1f : -1f;
            vector[index] += sign;
            // Skill tokens carry the ranking signal - weight known skills higher.
            for (String skill : SKILLS) {
                if (skill.equalsIgnoreCase(token)) {
                    vector[index] += sign * 2f;
                    break;
                }
            }
        }
        double norm = 0;
        for (float v : vector) {
            norm += v * v;
        }
        norm = Math.sqrt(norm);
        if (norm > 0) {
            for (int i = 0; i < vector.length; i++) {
                vector[i] /= (float) norm;
            }
        }
        return vector;
    }

    private static String afterMarker(String prompt) {
        int first = prompt.indexOf("---");
        int last = prompt.lastIndexOf("---");
        if (first >= 0 && last > first) {
            return prompt.substring(first + 3, last).trim();
        }
        return prompt.trim();
    }

    private static String section(String prompt, String start, String end) {
        int s = prompt.indexOf(start);
        if (s < 0) {
            return "";
        }
        s += start.length();
        int e = end == null ? prompt.length() : prompt.indexOf(end, s);
        if (e < 0) {
            e = prompt.length();
        }
        return prompt.substring(s, e).replace("---", " ").trim();
    }

    private static String extractTitle(String body) {
        for (String line : body.split("\\R")) {
            String trimmed = line.trim();
            if (trimmed.length() >= 3 && trimmed.length() <= 80
                    && !trimmed.toLowerCase(Locale.ROOT).startsWith("we are")
                    && !trimmed.toLowerCase(Locale.ROOT).startsWith("about")) {
                return trimmed.replaceAll("(?i)^(job title|title|role)\\s*:\\s*", "");
            }
        }
        return "Software Engineer";
    }

    private static double extractYears(String body) {
        Matcher m = Pattern.compile("(\\d+(?:\\.\\d+)?)\\s*\\+?\\s*(?:years|yrs)").matcher(body.toLowerCase(Locale.ROOT));
        return m.find() ? Double.parseDouble(m.group(1)) : 0;
    }

    private static String extractSeniority(String body) {
        String lower = body.toLowerCase(Locale.ROOT);
        if (lower.contains("principal")) return "PRINCIPAL";
        if (lower.contains("staff")) return "STAFF";
        if (lower.contains("senior") || lower.contains("sr.")) return "SENIOR";
        if (lower.contains("junior") || lower.contains("fresher") || lower.contains("entry")) return "JUNIOR";
        return "MID";
    }

    private static String extractLocation(String body) {
        for (String city : List.of("Chennai", "Bengaluru", "Bangalore", "Hyderabad", "Pune",
                "Mumbai", "Delhi", "Kochi", "Coimbatore", "Remote")) {
            if (body.toLowerCase(Locale.ROOT).contains(city.toLowerCase(Locale.ROOT))) {
                return city.equals("Bangalore") ? "Bengaluru" : city;
            }
        }
        return "";
    }

    private static double tokenOverlap(String a, String b) {
        Set<String> ta = tokens(a);
        Set<String> tb = tokens(b);
        if (ta.isEmpty()) {
            return 0;
        }
        long common = ta.stream().filter(tb::contains).count();
        return (double) common / ta.size();
    }

    private static Set<String> tokens(String text) {
        Set<String> out = new LinkedHashSet<>();
        for (String token : text.toLowerCase(Locale.ROOT).split("[^a-z0-9+#.]+")) {
            if (token.length() >= 3) {
                out.add(token);
            }
        }
        return out;
    }
}
