package com.example.rental_management.auth.dto;

import com.example.rental_management.user.entity.Role;
import jakarta.validation.constraints.NotNull;

public record SwitchRoleRequest(
        @NotNull(message = "Role is required")
        Role role,
        String email,
        String currentPassword
) {
}
