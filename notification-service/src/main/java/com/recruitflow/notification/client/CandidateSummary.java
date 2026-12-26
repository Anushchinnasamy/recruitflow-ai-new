package com.recruitflow.notification.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.UUID;

/**
 * source is a plain String, not Candidate Service's own CandidateSource enum -
 * deliberately not shared (that enum lives in candidate-service's own package, not
 * `common`). isReal() below is the addendum section 3.2 consent rule: only INTERNAL
 * (our own seeded test candidates) ever gets a real email; GITHUB/EXTERNAL_MOCK
 * candidates never opted in anywhere. A future rename of the INTERNAL value on the
 * source side would fail this comparison closed (treated as non-consenting, notification
 * SIMULATED rather than skipped) - the safe direction for an unrecognized value.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record CandidateSummary(UUID id, String name, String email, String source) {

    public boolean isReal() {
        return "INTERNAL".equals(source) || "APPLICATION".equals(source);
    }
}
