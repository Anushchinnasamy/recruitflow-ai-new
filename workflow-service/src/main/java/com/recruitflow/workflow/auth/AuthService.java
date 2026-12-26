package com.recruitflow.workflow.auth;

import com.recruitflow.common.exception.UnauthorizedException;
import com.recruitflow.common.security.JwtService;
import com.recruitflow.common.security.Role;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        // Duplicate email hits the DB's unique constraint and surfaces as a 409 via
        // common's GlobalExceptionHandler, same pattern as every other dedup case in
        // this codebase (Candidate Service, Workflow's own MatchDecision).
        User user = new User(
            request.name(), normalizeEmail(request.email()),
            passwordEncoder.encode(request.password()), request.role());
        return UserResponse.from(userRepository.save(user));
    }

    /** Public careers-portal registration: always CANDIDATE, never a caller-chosen role. */
    @Transactional
    public LoginResponse registerCandidate(CandidateRegisterRequest request) {
        if (request == null || request.name() == null || request.name().isBlank()
                || request.email() == null || !request.email().contains("@")
                || request.password() == null || request.password().length() < 6) {
            throw new IllegalArgumentException(
                "name, a valid email and a password of at least 6 characters are required");
        }
        String email = normalizeEmail(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "An account with this email already exists");
        }
        User user = userRepository.save(new User(
            request.name().trim(), email, passwordEncoder.encode(request.password()), Role.CANDIDATE));
        return LoginResponse.of(
            jwtService.generateToken(user.getId(), user.getEmail(), user.getRole(), user.getName()), user);
    }

    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(normalizeEmail(request.email()))
            .orElseThrow(() -> new UnauthorizedException("Invalid email or password"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            // Deliberately the same message as the "no such user" case above - don't
            // leak whether an email is registered via a different error message.
            throw new UnauthorizedException("Invalid email or password");
        }

        String token = jwtService.generateToken(user.getId(), user.getEmail(), user.getRole(), user.getName());
        return LoginResponse.of(token, user);
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
