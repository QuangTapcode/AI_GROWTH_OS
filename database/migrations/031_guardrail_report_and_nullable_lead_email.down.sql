-- Rollback Migration 031
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM leads WHERE contact_email IS NULL) THEN
        ALTER TABLE leads ALTER COLUMN contact_email SET NOT NULL;
    END IF;
END $$;

ALTER TABLE image_jobs
    DROP COLUMN IF EXISTS guardrail_report;
