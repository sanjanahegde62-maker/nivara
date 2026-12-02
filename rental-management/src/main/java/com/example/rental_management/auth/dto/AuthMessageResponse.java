package com.example.rental_management.auth.dto;

public record AuthMessageResponse(
        String message,
        boolean success
) {
}
