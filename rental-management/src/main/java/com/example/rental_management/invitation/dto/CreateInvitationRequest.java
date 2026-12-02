package com.example.rental_management.invitation.dto;

import com.example.rental_management.user.entity.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateInvitationRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Enter a valid email address")
        @Size(max = 254, message = "Email must be at most 254 characters")
        String email,

        @NotNull(message = "Role is required (MANAGER or MAINTENANCE_STAFF)")
        Role role,

        Long propertyId
) {
}
