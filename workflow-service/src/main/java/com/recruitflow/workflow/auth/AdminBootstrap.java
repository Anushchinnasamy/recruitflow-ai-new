package com.recruitflow.workflow.auth;

import com.recruitflow.common.security.Role;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Idempotent bootstrap (checked by email on every boot, so it also seeds the demo
 * candidate into databases created before the candidate role existed):
 *  - ADMIN from ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD
 *    (defaults admin@recruitflow.test / ChangeMe123!)
 *  - HR workspace ADMIN from HR_BOOTSTRAP_EMAIL / HR_BOOTSTRAP_PASSWORD
 *    (defaults demo@recruitflow.ai / demo1234) - the one-click HR sign-in
 *  - CANDIDATE from CANDIDATE_BOOTSTRAP_EMAIL / CANDIDATE_BOOTSTRAP_PASSWORD
 *    (defaults candidate@recruitflow.ai / candidate1234)
 * Existing accounts are never modified or reset.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;
    private final String candidateEmail;
    private final String candidatePassword;
    private final String candidateName;
    private final String hrEmail;
    private final String hrPassword;

    public AdminBootstrap(
        UserRepository userRepository,
        JdbcTemplate jdbcTemplate,
        PasswordEncoder passwordEncoder,
        @Value("${admin.bootstrap.email:admin@recruitflow.test}") String adminEmail,
        @Value("${admin.bootstrap.password:ChangeMe123!}") String adminPassword,
        @Value("${candidate.bootstrap.email:candidate@recruitflow.ai}") String candidateEmail,
        @Value("${candidate.bootstrap.password:candidate1234}") String candidatePassword,
        @Value("${candidate.bootstrap.name:Demo Candidate}") String candidateName,
        @Value("${hr.bootstrap.email:demo@recruitflow.ai}") String hrEmail,
        @Value("${hr.bootstrap.password:demo1234}") String hrPassword) {
        this.userRepository = userRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
        this.candidateEmail = candidateEmail;
        this.candidatePassword = candidatePassword;
        this.candidateName = candidateName;
        this.hrEmail = hrEmail;
        this.hrPassword = hrPassword;
    }

    @Override
    public void run(ApplicationArguments args) {
        migrateRoleConstraint();
        ensure("Bootstrap Admin", adminEmail, adminPassword, Role.ADMIN);
        ensure("HR Workspace", hrEmail, hrPassword, Role.ADMIN);
        ensure(candidateName, candidateEmail, candidatePassword, Role.CANDIDATE);
    }

    /**
     * Databases created before the CANDIDATE role existed carry a Hibernate-generated
     * check constraint (role in ('ADMIN','HR')) that ddl-auto:update never widens.
     * Recreate it with all current roles before bootstrapping, idempotently.
     */
    private void migrateRoleConstraint() {
        try {
            jdbcTemplate.execute("alter table app_user drop constraint if exists app_user_role_check");
            jdbcTemplate.execute("alter table app_user add constraint app_user_role_check "
                + "check (role in ('ADMIN','HR','CANDIDATE'))");
        } catch (Exception e) {
            log.warn("role constraint migration skipped: {}", e.getMessage());
        }
    }

    private void ensure(String name, String email, String password, Role role) {
        String normalized = email.trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmail(normalized)) {
            return;
        }
        userRepository.save(new User(name, normalized, passwordEncoder.encode(password), role));
        log.warn("Bootstrapped {} account email={} (change the bootstrap password env vars "
            + "before this runs anywhere but a solo dev machine).", role, normalized);
    }
}
