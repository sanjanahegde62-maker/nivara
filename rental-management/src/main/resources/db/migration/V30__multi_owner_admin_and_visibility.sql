-- V30: Multi-owner platform admin onboarding & property visibility controls
-- Additive migration only. Preserves all existing users (including account 1955),
-- existing properties (published by default), and all V1-V29 migrations.

ALTER TABLE properties
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_properties_is_published
    ON properties (is_published);

ALTER TABLE owner_onboarding_requests
    ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE owner_onboarding_requests
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_owner_onboarding_user_id
    ON owner_onboarding_requests (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_owner_onboarding_pending_user
    ON owner_onboarding_requests (user_id)
    WHERE status = 'PENDING' AND user_id IS NOT NULL;
