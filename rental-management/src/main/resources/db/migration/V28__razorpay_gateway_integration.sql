-- V28: Razorpay gateway fields on billing_payments + razorpay_webhook_events audit/dedup table

ALTER TABLE billing_payments
    ADD COLUMN IF NOT EXISTS gateway_provider VARCHAR(30),
    ADD COLUMN IF NOT EXISTS gateway_order_id VARCHAR(100),
    ADD COLUMN IF NOT EXISTS gateway_payment_id VARCHAR(100),
    ADD COLUMN IF NOT EXISTS gateway_signature VARCHAR(255),
    ADD COLUMN IF NOT EXISTS currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    ADD COLUMN IF NOT EXISTS amount_paise BIGINT,
    ADD COLUMN IF NOT EXISTS failure_reason VARCHAR(255),
    ADD COLUMN IF NOT EXISTS refund_id VARCHAR(100);

CREATE UNIQUE INDEX IF NOT EXISTS uq_billing_payment_gateway_order_id
    ON billing_payments (gateway_order_id)
    WHERE gateway_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_billing_payment_gateway_payment_id
    ON billing_payments (gateway_payment_id)
    WHERE gateway_payment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS razorpay_webhook_events (
    id                  BIGSERIAL       PRIMARY KEY,
    event_id            VARCHAR(120),
    event_type          VARCHAR(80)     NOT NULL,
    gateway_order_id    VARCHAR(100),
    gateway_payment_id  VARCHAR(100),
    payload             TEXT            NOT NULL,
    status              VARCHAR(30)     NOT NULL,
    error_message       VARCHAR(500),
    received_at         TIMESTAMP       NOT NULL,
    processed_at        TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_razorpay_webhook_event_id
    ON razorpay_webhook_events (event_id)
    WHERE event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_razorpay_webhook_order_id
    ON razorpay_webhook_events (gateway_order_id);

