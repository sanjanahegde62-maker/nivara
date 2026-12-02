-- V26: Safely reconcile Google account 2010 (dawwgjustanother73@gmail.com) into canonical Owner account 1955 (jaana123@gmail.com)
-- Preserves canonical Owner 1955, all 2+ owned properties, foreign keys, and audit history.

CREATE TABLE IF NOT EXISTS account_merge_audit (
    id BIGSERIAL PRIMARY KEY,
    source_user_id BIGINT NOT NULL,
    target_user_id BIGINT NOT NULL,
    source_email VARCHAR(255) NOT NULL,
    previous_target_email VARCHAR(255) NOT NULL,
    new_target_email VARCHAR(255) NOT NULL,
    merged_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reason TEXT
);

DO $$
DECLARE
    v_source_exists BOOLEAN;
    v_target_exists BOOLEAN;
    v_google_id VARCHAR(255);
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM users
        WHERE id = 2010 AND LOWER(TRIM(email)) = 'dawwgjustanother73@gmail.com' AND status <> 'MERGED'
    ) INTO v_source_exists;

    SELECT EXISTS(
        SELECT 1 FROM users
        WHERE id = 1955 AND LOWER(TRIM(email)) = 'jaana123@gmail.com'
    ) INTO v_target_exists;

    IF v_source_exists AND v_target_exists THEN
        SELECT google_id INTO v_google_id FROM users WHERE id = 2010;

        -- 1. Reassign any foreign-key references from 2010 to canonical account 1955 safely
        UPDATE properties SET owner_id = 1955 WHERE owner_id = 2010;

        INSERT INTO property_managers (property_id, manager_id, assigned_at)
        SELECT property_id, 1955, assigned_at
        FROM property_managers
        WHERE manager_id = 2010
        ON CONFLICT (property_id, manager_id) DO NOTHING;
        DELETE FROM property_managers WHERE manager_id = 2010;

        -- Applications: avoid duplicate (unit_id, tenant_id) if any unique constraint exists
        UPDATE applications a
        SET tenant_id = 1955
        WHERE a.tenant_id = 2010
          AND NOT EXISTS (
              SELECT 1 FROM applications existing
              WHERE existing.tenant_id = 1955 AND existing.unit_id = a.unit_id
          );
        DELETE FROM applications WHERE tenant_id = 2010;

        UPDATE leases SET tenant_id = 1955 WHERE tenant_id = 2010;
        UPDATE maintenance_requests SET tenant_id = 1955 WHERE tenant_id = 2010;
        UPDATE maintenance_requests SET assigned_staff_id = 1955 WHERE assigned_staff_id = 2010;
        UPDATE rent_reminder_configs SET creator_id = 1955 WHERE creator_id = 2010;

        -- In-app notifications: respect uq_notification_charge_recipient_type
        UPDATE in_app_notifications n
        SET recipient_id = 1955
        WHERE n.recipient_id = 2010
          AND (
              n.rent_charge_id IS NULL
              OR NOT EXISTS (
                  SELECT 1 FROM in_app_notifications existing
                  WHERE existing.recipient_id = 1955
                    AND existing.rent_charge_id = n.rent_charge_id
                    AND existing.notification_type = n.notification_type
              )
          );
        DELETE FROM in_app_notifications WHERE recipient_id = 2010;

        UPDATE owner_onboarding_requests SET reviewed_by = 1955 WHERE reviewed_by = 2010;
        UPDATE staff_invitations SET invited_by = 1955 WHERE invited_by = 2010;

        DELETE FROM email_verification_tokens WHERE user_id = 2010;
        DELETE FROM password_reset_tokens WHERE user_id = 2010;

        -- 2. Archive duplicate account 2010 first so UNIQUE(email) and UNIQUE(google_id) are freed safely
        UPDATE users
        SET google_id = NULL,
            email = 'merged-2010-dawwgjustanother73@gmail.com.archived',
            status = 'MERGED',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = 2010;

        -- 3. Update canonical Owner account 1955 to use dawwgjustanother73@gmail.com and its Google identity
        UPDATE users
        SET email = 'dawwgjustanother73@gmail.com',
            google_id = v_google_id,
            auth_provider = CASE
                WHEN password_hash IS NOT NULL THEN 'BOTH'
                ELSE 'GOOGLE'
            END,
            email_verified = TRUE,
            role = 'OWNER',
            status = 'ACTIVE',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = 1955;

        -- 4. Ensure OWNER role exists in user_roles for 1955
        INSERT INTO user_roles (user_id, role)
        VALUES (1955, 'OWNER')
        ON CONFLICT (user_id, role) DO NOTHING;

        -- 5. Record permanent merge audit entry
        INSERT INTO account_merge_audit (
            source_user_id, target_user_id, source_email, previous_target_email, new_target_email, reason
        ) VALUES (
            2010,
            1955,
            'dawwgjustanother73@gmail.com',
            'jaana123@gmail.com',
            'dawwgjustanother73@gmail.com',
            'Linked Google account 2010 into canonical property-owning Owner account 1955'
        );
    END IF;
END $$;
