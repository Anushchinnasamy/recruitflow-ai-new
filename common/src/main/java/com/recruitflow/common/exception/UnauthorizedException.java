package com.recruitflow.common.exception;

/** Failed authentication (bad credentials, invalid/expired token) - 401, not 400 or 403. */
public class UnauthorizedException extends RuntimeException {

    public UnauthorizedException(String message) {
        super(message);
    }
}
