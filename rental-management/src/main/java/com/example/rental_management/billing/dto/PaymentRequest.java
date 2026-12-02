package com.example.rental_management.billing.dto;

import java.math.BigDecimal;

/**
 * Inbound request body for POST /payments.
 */
public record PaymentRequest(
        Long rentChargeId,
        BigDecimal amount,
        String paymentMethod,
        String reference,
        String idempotencyKey
) {
    public PaymentRequest(Long rentChargeId, BigDecimal amount, String paymentMethod, String reference) {
        this(rentChargeId, amount, paymentMethod, reference, null);
    }
}
