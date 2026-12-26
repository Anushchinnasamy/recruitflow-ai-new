-- RecruitFlow AI Supabase prep: schemas + pgvector. JPA ddl-auto creates tables per service.
create extension if not exists vector;
create extension if not exists pgcrypto;
create schema if not exists candidate;
create schema if not exists job;
create schema if not exists matching;
create schema if not exists workflow;
create schema if not exists notification;
-- Matching embeddings (pgvector) example index once table exists:
-- create index if not exists idx_candidate_embedding on matching.candidate_embedding using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- Candidate careers portal (candidate-service JPA ddl-auto also creates these).
-- candidates.source gains 'APPLICATION' (external_ref = candidate account email);
-- profile fields + resume metadata/extracted skills live in candidates.structured jsonb.
create table if not exists candidate_applications (
    id uuid primary key,
    job_id uuid not null,
    job_title varchar(255),
    candidate_id uuid not null,
    user_id uuid,
    candidate_name varchar(255),
    candidate_email varchar(255) not null,
    status varchar(32) not null,
    match_score integer,
    reasoning text,
    concerns jsonb,
    ai_provider varchar(64),
    cover_letter text,
    phone varchar(64),
    notice_period varchar(128),
    current_ctc varchar(128),
    expected_ctc varchar(128),
    resume_file_name varchar(512),
    applied_at timestamptz not null,
    updated_at timestamptz not null,
    unique (candidate_email, job_id)
);
create index if not exists idx_candidate_applications_job on candidate_applications (job_id);
create index if not exists idx_candidate_applications_email on candidate_applications (candidate_email);
create table if not exists candidate_application_timeline (
    id uuid primary key,
    application_id uuid not null references candidate_applications (id),
    status varchar(32) not null,
    note text,
    created_at timestamptz not null
);
create index if not exists idx_application_timeline_app on candidate_application_timeline (application_id, created_at);
-- app_user.role gains 'CANDIDATE' (no DB check constraint exists; seeded demo
-- candidate@recruitflow.ai by workflow-service bootstrap, idempotent by email).
