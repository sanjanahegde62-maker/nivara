-- V27: Add lease rent_due_day, payment idempotency & status expansion, and reminder overdue interval

ALTER TABLE leases
    ADD COLUMN IF NOT EXISTS rent_due_day INT;

ALTER TABLE leases
    DROP CONSTRAINT IF EXISTS chk_lease_rent_due_day;

ALTER TABLE leases
    ADD CONSTRAINT chk_lease_rent_due_day
        CHECK (rent_due_day IS NULL OR (rent_due_day >= 1 AND rent_due_day <= 31));

ALTER TABLE billing_payments
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100),
    ADD COLUMN IF NOT EXISTS is_simulated BOOLEAN NOT NULL DEFAULT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_billing_payment_idempotency
    ON billing_payments (rent_charge_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

ALTER TABLE billing_payments
    DROP CONSTRAINT IF EXISTS chk_billing_payment_status;

ALTER TABLE billing_payments
    ADD CONSTRAINT chk_billing_payment_status
        CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED'));

ALTER TABLE ledger_entries
    DROP CONSTRAINT IF EXISTS chk_ledger_entry_type;

ALTER TABLE ledger_entries
    ADD CONSTRAINT chk_ledger_entry_type
        CHECK (entry_type IN ('RENT_CHARGE', 'PAYMENT', 'LATE_FEE', 'LEASE_EXPIRY_NOTICE', 'REFUND'));

ALTER TABLE rent_reminder_configs
    ADD COLUMN IF NOT EXISTS overdue_interval_days INT NOT NULL DEFAULT 3;

ALTER TABLE rent_reminder_configs
    DROP CONSTRAINT IF EXISTS chk_reminder_overdue_interval;

ALTER TABLE rent_reminder_configs
    ADD CONSTRAINT chk_reminder_overdue_interval
        CHECK (overdue_interval_days >= 1 AND overdue_interval_days <= 30);

