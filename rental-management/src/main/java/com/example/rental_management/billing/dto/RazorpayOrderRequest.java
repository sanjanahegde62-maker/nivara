package com.example.rental_management.billing.dto;

import java.math.BigDecimal;

public record RazorpayOrderRequest(
        Long rentChargeId,
        BigDecimal amount
) {}

