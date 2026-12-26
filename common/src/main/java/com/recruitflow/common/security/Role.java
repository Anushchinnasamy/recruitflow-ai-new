package com.recruitflow.common.security;

/** ADMIN/HR run hiring; CANDIDATE is a public careers-portal user who can manage
 *  only their own profile and applications (gateway + candidate-service enforce it). */
public enum Role {
    ADMIN,
    HR,
    CANDIDATE
}
