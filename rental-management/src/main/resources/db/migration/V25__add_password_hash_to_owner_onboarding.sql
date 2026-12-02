-- V25: Allow prospective owners to set a password hash during onboarding application
ALTER TABLE owner_onboarding_requests
    ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
