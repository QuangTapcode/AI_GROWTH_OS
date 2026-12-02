-- Migration 031: Ensure image_jobs.guardrail_report exists on migrated DBs and allow NULL leads.contact_email (GAP-COM-7)
ALTER TABLE image_jobs
    ADD COLUMN IF NOT EXISTS guardrail_report JSONB;

ALTER TABLE leads
    ALTER COLUMN contact_email DROP NOT NULL;
