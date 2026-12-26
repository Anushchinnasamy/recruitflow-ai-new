package com.recruitflow.matching.ranking;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Backfills match_origin on pre-existing DBs: every row ranked before the
 * SUGGESTED/APPLIED split is a suggestion (portal applicants re-enter as
 * APPLIED the next time they apply / application-score syncs), and suggested
 * rows carry no pipeline stage. Idempotent; the column itself (with its
 * 'SUGGESTED' default) is added by Hibernate ddl-auto=update before this runs.
 */
@Component
public class MatchOriginMigration implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(MatchOriginMigration.class);
    private final JdbcTemplate jdbcTemplate;

    public MatchOriginMigration(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbcTemplate.execute(
                "update job_candidate_match set match_origin = 'SUGGESTED' where match_origin is null");
            jdbcTemplate.execute(
                "update job_candidate_match set pipeline_stage = null "
                    + "where match_origin = 'SUGGESTED' and decision is null");
        } catch (Exception e) {
            log.warn("match_origin migration skipped: {}", e.getMessage());
        }
    }
}
