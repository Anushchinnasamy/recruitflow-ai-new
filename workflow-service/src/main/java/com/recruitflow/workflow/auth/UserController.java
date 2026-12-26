package com.recruitflow.workflow.auth;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal, unauthenticated GET like every other cross-service lookup in this system
 * (MatchingServiceClient's GET /matches/{id}, CandidateServiceClient's GET
 * /candidates) - Notification Service (Phase 8) needs the HR/ADMIN roster to resolve
 * who gets a "shortlist ready" email, and there's no per-job "posted by" owner to
 * narrow it to (see CONVENTIONS.md Phase 7a note on that same scope gap for audit).
 */
@Tag(name = "Users", description = "HR/Admin roster - read-only, used by Notification Service to resolve recipients")
@RestController
@RequestMapping("/users")
public class UserController {

    private final UserRepository userRepository;

    public UserController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @GetMapping
    public List<UserResponse> list() {
        // HR/ADMIN roster only - candidate-portal users must never receive HR mail.
        return userRepository.findAll().stream()
            .filter(u -> u.getRole() != com.recruitflow.common.security.Role.CANDIDATE)
            .map(UserResponse::from).toList();
    }
}
