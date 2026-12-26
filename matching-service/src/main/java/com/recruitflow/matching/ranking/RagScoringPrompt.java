package com.recruitflow.matching.ranking;

/**
 * The actual RAG scoring prompt lives here, not in AI Service (same split as Job
 * Service's JdParsePrompt - design doc section 1). "Retrieve" already happened (the
 * pgvector top-K search); this is the "augment prompt, generate" half of the RAG
 * pipeline: the retrieved JD + candidate text becomes the prompt context.
 */
final class RagScoringPrompt {

    private RagScoringPrompt() {
    }

    static String build(String jdText, String candidateText) {
        return build(jdText, candidateText, null);
    }

    /**
     * feedbackContext is the Phase 7 feedback loop: when HR rejects a match, the
     * remaining PENDING candidates for that job get re-scored with the rejection
     * reasoning folded into the prompt - a genuine second signal beyond the original
     * JD text, not just a re-run of the identical prompt.
     */
    static String build(String jdText, String candidateText, String feedbackContext) {
        String feedbackBlock = (feedbackContext == null || feedbackContext.isBlank())
            ? ""
            : """

              An HR reviewer recently rejected another candidate who was matched to this
              same job, for this reason: "%s"
              Take this into account if it's relevant to this candidate too.
              """.formatted(feedbackContext);

        return """
            You are scoring how well a candidate matches a job opening. Return ONLY a
            single JSON object - no markdown, no explanation, no code fences - with
            exactly these keys:

            - "score": integer from 0 to 100, how well the candidate matches the job overall
            - "reasoning": string, a brief 1-2 sentence explanation of the score
            - "concerns": array of strings, specific concerns about this match (empty array if none)
            %s
            Job:
            ---
            %s
            ---

            Candidate:
            ---
            %s
            ---
            """.formatted(feedbackBlock, jdText, candidateText);
    }
}
