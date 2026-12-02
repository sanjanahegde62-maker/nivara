package com.example.rental_management.auth.dto;

import com.example.rental_management.user.entity.Role;
import jakarta.validation.constraints.NotBlank;

public record GoogleAuthRequest(
        @NotBlank(message = "Google ID token is required")
        String idToken,
        Role role
) {
}
