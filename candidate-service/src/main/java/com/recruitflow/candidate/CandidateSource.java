package com.recruitflow.candidate;

/**
 * Drives the consent rule from the Notification addendum (section 3.2): INTERNAL
 * candidates get real emails, GITHUB/EXTERNAL_MOCK ones only get simulated/logged
 * notifications since they never opted in anywhere.
 */
public enum CandidateSource {
    INTERNAL,
    GITHUB,
    EXTERNAL_MOCK,
    /** Self-registered careers-portal applicant (externalRef = account email). Consented, like INTERNAL. */
    APPLICATION
}
