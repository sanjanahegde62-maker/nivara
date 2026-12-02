-- V21: Rent reminder configurations and in-app notifications

CREATE TABLE rent_reminder_configs (
    id              BIGSERIAL       PRIMARY KEY,
    lease_id        BIGINT          NOT NULL UNIQUE,
    property_id     BIGINT          NOT NULL,
    creator_id      BIGINT          NOT NULL,
    days_before_due INT             NOT NULL DEFAULT 2,
    custom_message  TEXT,
    is_active       BOOLEAN         NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP       NOT NULL,
    updated_at      TIMESTAMP       NOT NULL,

    CONSTRAINT fk_reminder_config_lease
        FOREIGN KEY (lease_id) REFERENCES leases(id) ON DELETE CASCADE,

    CONSTRAINT fk_reminder_config_property
        FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,

    CONSTRAINT fk_reminder_config_creator
        FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE,

    CONSTRAINT chk_reminder_days
        CHECK (days_before_due >= 1 AND days_before_due <= 30)
);

CREATE INDEX idx_reminder_config_lease ON rent_reminder_configs(lease_id);
CREATE INDEX idx_reminder_config_property ON rent_reminder_configs(property_id);
CREATE INDEX idx_reminder_config_creator ON rent_reminder_configs(creator_id);

CREATE TABLE in_app_notifications (
    id                  BIGSERIAL       PRIMARY KEY,
    recipient_id        BIGINT          NOT NULL,
    title               VARCHAR(255)    NOT NULL,
    message             TEXT            NOT NULL,
    notification_type   VARCHAR(50)     NOT NULL,
    rent_charge_id      BIGINT,
    lease_id            BIGINT,
    action_url          VARCHAR(255),
    is_read             BOOLEAN         NOT NULL DEFAULT FALSE,
    read_at             TIMESTAMP,
    created_at          TIMESTAMP       NOT NULL,

    CONSTRAINT fk_notification_recipient
        FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,

    CONSTRAINT fk_notification_charge
        FOREIGN KEY (rent_charge_id) REFERENCES rent_charges(id) ON DELETE SET NULL,

    CONSTRAINT fk_notification_lease
        FOREIGN KEY (lease_id) REFERENCES leases(id) ON DELETE SET NULL
);

CREATE INDEX idx_notification_recipient_read ON in_app_notifications(recipient_id, is_read);
CREATE INDEX idx_notification_created_at ON in_app_notifications(created_at DESC);

-- Guarantee idempotency: at most one notification of a specific type per rent charge per recipient
CREATE UNIQUE INDEX uq_notification_charge_recipient_type
    ON in_app_notifications (recipient_id, rent_charge_id, notification_type)
    WHERE rent_charge_id IS NOT NULL;
