package com.recruitflow.workflow.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.recruitflow.common.exception.ErrorResponse;
import com.recruitflow.common.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;

/** Shared by the 401 entry point and 403 access-denied handler - both need the same ErrorResponse JSON shape as every other error in this codebase. */
@Component
public class SecurityErrorWriter {

    private final ObjectMapper objectMapper;

    public SecurityErrorWriter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public void write(HttpServletRequest request, HttpServletResponse response, HttpStatus status, String message)
        throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ErrorResponse body = new ErrorResponse(
            Instant.now(), status.value(), status.getReasonPhrase(), message,
            request.getRequestURI(), MDC.get(CorrelationIdFilter.MDC_KEY));
        response.getWriter().write(objectMapper.writeValueAsString(body));
    }
}
