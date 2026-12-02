package com.example.rental_management.billing.dto;

public record RazorpayConfigResponse(
        boolean configured,
        boolean testMode,
        boolean demoMode,
        String keyId
) {}
