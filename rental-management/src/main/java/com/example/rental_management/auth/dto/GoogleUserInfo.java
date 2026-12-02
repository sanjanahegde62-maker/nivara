package com.example.rental_management.auth.dto;

public record GoogleUserInfo(
        String googleId,
        String email,
        String name,
        boolean emailVerified
) {
}
