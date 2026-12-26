package com.recruitflow.common.exception;

import com.recruitflow.common.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Registered as a @Bean (see CommonAutoConfiguration) rather than found by component
 * scan, since every service's main class lives in a sibling package to
 * com.recruitflow.common and Spring Boot only scans below the main class by default.
 * Spring still honors @RestControllerAdvice on a manually-registered bean.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(NotFoundException.class)
    public ResponseEntity<ErrorResponse> handleNotFound(NotFoundException ex, HttpServletRequest request) {
        return build(HttpStatus.NOT_FOUND, ex.getMessage(), request);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleBadRequest(IllegalArgumentException ex, HttpServletRequest request) {
        return build(HttpStatus.BAD_REQUEST, ex.getMessage(), request);
    }

    @ExceptionHandler(UnauthorizedException.class)
    public ResponseEntity<ErrorResponse> handleUnauthorized(UnauthorizedException ex, HttpServletRequest request) {
        return build(HttpStatus.UNAUTHORIZED, ex.getMessage(), request);
    }

    /**
     * Found live in Phase 7a: @PreAuthorize throws AccessDeniedException from *inside*
     * the controller method invocation (it's a method-security AOP interceptor), so it
     * propagates through Spring MVC's own exception resolution - this class - before it
     * can ever reach Spring Security's filter-level ExceptionTranslationFilter /
     * AccessDeniedHandler. Without this specific handler, the generic Exception.class
     * catch-all below swallows it into a 500. URL-pattern-based denials (configured
     * directly in a SecurityFilterChain, not via @PreAuthorize) still go through the
     * filter-level handler in whichever service defines one.
     */
    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(
        org.springframework.security.access.AccessDeniedException ex, HttpServletRequest request) {
        return build(HttpStatus.FORBIDDEN, "Insufficient permissions for this action", request);
    }

    /**
     * A DB-level unique constraint violation (e.g. Candidate's (source, external_ref)
     * dedup constraint) is a client-correctable conflict, not a server error - 409, not 500.
     */
    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleConflict(
        org.springframework.dao.DataIntegrityViolationException ex, HttpServletRequest request) {
        return build(HttpStatus.CONFLICT, ex.getMostSpecificCause().getMessage(), request);
    }

    /**
     * Phase 9e: the Resilience4j circuit breaker guarding AI Service calls throws this
     * once it trips open - a caller-visible 503 ("try again shortly") is a much better
     * signal than the generic 500 the Exception.class handler below would otherwise give,
     * since this specifically means "known-unavailable, back off," not "something broke."
     */
    @ExceptionHandler(io.github.resilience4j.circuitbreaker.CallNotPermittedException.class)
    public ResponseEntity<ErrorResponse> handleCircuitOpen(
        io.github.resilience4j.circuitbreaker.CallNotPermittedException ex, HttpServletRequest request) {
        return build(HttpStatus.SERVICE_UNAVAILABLE, "AI Service is currently unavailable - please try again shortly", request);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnexpected(Exception ex, HttpServletRequest request) {
        // Spring's own framework exceptions (e.g. NoResourceFoundException for unmapped
        // routes) implement ErrorResponse directly - some via a shared superclass, some
        // (like NoResourceFoundException) only via the interface - so `instanceof` here
        // catches both, instead of a second @ExceptionHandler that only matches the
        // superclass case.
        if (ex instanceof org.springframework.web.ErrorResponse errorResponse) {
            HttpStatus status = HttpStatus.valueOf(errorResponse.getStatusCode().value());
            String message = errorResponse.getBody().getDetail() != null
                ? errorResponse.getBody().getDetail() : ex.getMessage();
            return build(status, message, request);
        }
        return build(HttpStatus.INTERNAL_SERVER_ERROR, ex.getMessage(), request);
    }

    private ResponseEntity<ErrorResponse> build(HttpStatus status, String message, HttpServletRequest request) {
        ErrorResponse body = new ErrorResponse(
            Instant.now(),
            status.value(),
            status.getReasonPhrase(),
            message,
            request.getRequestURI(),
            MDC.get(CorrelationIdFilter.MDC_KEY)
        );
        return ResponseEntity.status(status).body(body);
    }
}
