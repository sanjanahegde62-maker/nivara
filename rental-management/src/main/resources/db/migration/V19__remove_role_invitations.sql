-- V18 may already have been applied in existing deployments. Keep V18 immutable
-- and remove its unused invitation table through this forward-only migration.
DROP TABLE IF EXISTS role_invitations;
