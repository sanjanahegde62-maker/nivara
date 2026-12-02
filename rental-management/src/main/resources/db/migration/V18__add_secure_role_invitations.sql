CREATE TABLE role_invitations (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(320) NOT NULL,
    role VARCHAR(30) NOT NULL,
    code_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP NULL,
    CONSTRAINT chk_role_invitations_role CHECK (role IN ('OWNER', 'MANAGER', 'MAINTENANCE_STAFF'))
);

CREATE INDEX idx_role_invitations_email_expires ON role_invitations (email, expires_at);
