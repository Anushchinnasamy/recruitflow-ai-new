package com.recruitflow.job;

/**
 * The actual JD-parsing prompt lives here, not in AI Service (design doc section 1:
 * AI Service is model access only). AI Service's format=json guarantees syntactically
 * valid JSON back - it does NOT guarantee these exact keys or types, so the prompt has
 * to be explicit and repetitive about the schema. A 3B local model will occasionally
 * still drift (e.g. skills as a string instead of an array); Phase 4 doesn't add
 * validation/retry for that - see the DoD notes for what was actually observed.
 */
final class JdParsePrompt {

    private JdParsePrompt() {
    }

    static String build(String rawJd) {
        return """
            You are extracting structured data from a job description. Return ONLY a
            single JSON object - no markdown, no explanation, no code fences - with
            exactly these keys:

            - "title": string, the job title
            - "skills": array of strings, specific technical skills mentioned (e.g. "Java", "Kafka"), not full sentences
            - "years_exp": number, the minimum years of experience required (0 if not specified)
            - "seniority": string, exactly one of "JUNIOR", "MID", "SENIOR", "STAFF", "PRINCIPAL"
            - "location": string, the job location, or "Remote" if remote, or "" if not specified

            Job description:
            ---
            %s
            ---
            """.formatted(rawJd);
    }
}
