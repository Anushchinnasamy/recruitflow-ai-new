package com.recruitflow.notification;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Widens Hibernate-generated enum check constraints on pre-existing DBs
 *  (HR_APPLICATION_RECEIVED type, LOGGED status). Idempotent. */
@Component
public class TypeConstraintMigration implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(TypeConstraintMigration.class);
    private final JdbcTemplate jdbcTemplate;
    public TypeConstraintMigration(JdbcTemplate jdbcTemplate) { this.jdbcTemplate = jdbcTemplate; }
    @Override public void run(ApplicationArguments args) {
        try {
            jdbcTemplate.execute("alter table notification drop constraint if exists notification_type_check");
            jdbcTemplate.execute("alter table notification add constraint notification_type_check check (type in "
                + "('SHORTLISTED','REJECTED','INFO_REQUESTED','HR_SHORTLIST_READY',"
                + "'ENRICHMENT_APPROVAL_REQUESTED','HR_APPLICATION_RECEIVED',"
                + "'APPLICATION_MESSAGE','HR_APPLICATION_MESSAGE','JOB_INVITATION'))");
            jdbcTemplate.execute("alter table notification drop constraint if exists notification_status_check");
            jdbcTemplate.execute("alter table notification add constraint notification_status_check check (status in "
                + "('SENT','FAILED','SIMULATED','LOGGED'))");
        } catch (Exception e) { log.warn("notification constraint migration skipped: {}", e.getMessage()); }
    }
}
