package com.recruitflow.candidate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Widens the Hibernate-generated source check constraint on pre-existing DBs so
 *  APPLICATION-source candidates (public portal) can be inserted. Idempotent. */
@Component
public class SourceConstraintMigration implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(SourceConstraintMigration.class);
    private final JdbcTemplate jdbcTemplate;
    public SourceConstraintMigration(JdbcTemplate jdbcTemplate) { this.jdbcTemplate = jdbcTemplate; }
    @Override public void run(ApplicationArguments args) {
        try {
            jdbcTemplate.execute("alter table candidates drop constraint if exists candidates_source_check");
            jdbcTemplate.execute("alter table candidates add constraint candidates_source_check "
                + "check (source in ('INTERNAL','GITHUB','EXTERNAL_MOCK','APPLICATION'))");
        } catch (Exception e) { log.warn("source constraint migration skipped: {}", e.getMessage()); }
    }
}
