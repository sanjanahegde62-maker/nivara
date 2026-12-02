package com.example.rental_management.billing.dto;

public record RazorpayFailureRequest(
        String razorpayOrderId,
        String reason
) {}

