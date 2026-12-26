package com.recruitflow.common.exception;

/** Thrown by any service when a requested entity (job, candidate, match, ...) doesn't exist. */
public class NotFoundException extends RuntimeException {

    public NotFoundException(String message) {
        super(message);
    }
}
