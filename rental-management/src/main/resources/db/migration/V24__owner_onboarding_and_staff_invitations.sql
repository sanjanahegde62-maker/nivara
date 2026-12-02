-- V24: Owner onboarding requests and secure staff invitations

CREATE TABLE IF NOT EXISTS owner_onboarding_requests (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(254) NOT NULL,
    phone VARCHAR(20),
    business_name VARCHAR(150),
    property_count INT DEFAULT 1,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes TEXT,
    CONSTRAINT chk_owner_onboarding_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

CREATE INDEX IF NOT EXISTS idx_owner_onboarding_email ON owner_onboarding_requests(email);
CREATE INDEX IF NOT EXISTS idx_owner_onboarding_status ON owner_onboarding_requests(status);

CREATE TABLE IF NOT EXISTS staff_invitations (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(320) NOT NULL,
    role VARCHAR(30) NOT NULL,
    property_id BIGINT REFERENCES properties(id) ON DELETE CASCADE,
    invited_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    used_at TIMESTAMP,
    CONSTRAINT chk_staff_invitations_role CHECK (role IN ('MANAGER', 'MAINTENANCE_STAFF'))
);

CREATE INDEX IF NOT EXISTS idx_staff_invitations_token_hash ON staff_invitations(token_hash);
CREATE INDEX IF NOT EXISTS idx_staff_invitations_email ON staff_invitations(email);
CREATE INDEX IF NOT EXISTS idx_staff_invitations_invited_by ON staff_invitations(invited_by);
