package com.recruitflow.notification;

/**
 * No PENDING state: a Notification row is only ever written once the outcome is known
 * (addendum section 3.4) - SIMULATED for GITHUB/EXTERNAL_MOCK candidates (never a real
 * send attempt at all), SENT/FAILED for a real one after the retry loop concludes.
 */
public enum NotificationStatus {
    SENT,
    FAILED,
    SIMULATED,
    /** Local log-only mail mode: rendered and logged, deliberately not sent via SMTP. */
    LOGGED
}
