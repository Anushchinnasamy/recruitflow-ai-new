package com.recruitflow.notification;

/**
 * Addendum section 4's data model. ENRICHMENT_FAILED is still deliberately not modeled -
 * the forward-recovery timeout path (EnrichmentTimeoutChecker.resumeWithAvailable)
 * still publishes a normal matching.completed, so a degraded shortlist just looks like
 * a normal HR_SHORTLIST_READY email; that gap is unchanged by the approval gate below.
 *
 * ENRICHMENT_APPROVAL_REQUESTED is new: Matching Service's saga was extended with an
 * HR/admin approval step in front of external (GitHub) sourcing - see
 * EnrichmentApprovalRequestedListener. Same "HR needs to go look at something" shape
 * as HR_SHORTLIST_READY, different trigger.
 */
public enum NotificationType {
    SHORTLISTED,
    REJECTED,
    INFO_REQUESTED,
    HR_SHORTLIST_READY,
    ENRICHMENT_APPROVAL_REQUESTED,
    /** A careers-portal candidate applied; HR/ADMIN are notified. */
    HR_APPLICATION_RECEIVED,
    /** HR/ADMIN sent a message (or info request) on an application; candidate is notified. */
    APPLICATION_MESSAGE,
    /** Candidate replied in an application thread; HR/ADMIN are notified. */
    HR_APPLICATION_MESSAGE,
    /** Strong suggested match invited to apply; candidate is notified in-app + email. */
    JOB_INVITATION
}
