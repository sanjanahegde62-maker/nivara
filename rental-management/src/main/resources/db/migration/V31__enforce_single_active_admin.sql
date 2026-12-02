-- V31: Enforce at most one platform ADMIN at the database level across all backend instances
-- Additive migration only. Does not modify V1-V30 or any existing user/property/lease records.

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_single_active_admin
    ON users ((1))
    WHERE status = 'ACTIVE' AND role = 'ADMIN';

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_roles_single_admin
    ON user_roles (role)
    WHERE role = 'ADMIN';
