package com.example.rental_management.billing.dto;

import java.math.BigDecimal;

public record RazorpayOrderResponse(
        String keyId,
        String orderId,
        long amountPaise,
        BigDecimal amountRupees,
        String currency,
        boolean testMode,
        boolean demoMode,
        Long paymentId,
        Long rentChargeId,
        String propertyName,
        String unitNumber,
        String billingPeriod,
        String tenantName,
        String tenantEmail,
        String tenantPhone
) {}
