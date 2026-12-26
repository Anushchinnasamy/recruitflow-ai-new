package com.recruitflow.matching.web;

import com.recruitflow.matching.ranking.AwaitingEnrichment;
import java.time.Instant;
import java.util.List;

/**
 * awaiting=false (with everything else empty/null) is the "not parked" case - kept as
 * a single always-200 shape so the frontend's poller doesn't have to special-case 404.
 * candidateThreshold, not a live deficit: AwaitingEnrichment only stores the threshold
 * it was parked against, and recomputing "how many candidates has the pool grown to
 * since" would mean another embedding call just to render a banner.
 *
 * blocking distinguishes the two triggers the frontend needs to render differently:
 * true means ranking hasn't happened yet (deficit gate); false means it has and the
 * job already has a real shortlist, this is just an advisory offer (weak-quality
 * trigger, see RankingService.maybeOfferExternalSourcing).
 */
public record AwaitingEnrichmentResponse(boolean awaiting, List<String> skills, int candidateThreshold, Instant requestedAt, boolean blocking) {

    public static AwaitingEnrichmentResponse notAwaiting() {
        return new AwaitingEnrichmentResponse(false, List.of(), 0, null, true);
    }

    @SuppressWarnings("unchecked")
    public static AwaitingEnrichmentResponse from(AwaitingEnrichment awaiting) {
        Object skills = awaiting.getStructuredJd().get("skills");
        List<String> skillList = skills instanceof List<?> list
            ? list.stream().map(String::valueOf).toList()
            : List.of();
        return new AwaitingEnrichmentResponse(
            true, skillList, awaiting.getCandidateThreshold(), awaiting.getRequestedAt(), awaiting.isBlocking());
    }
}
