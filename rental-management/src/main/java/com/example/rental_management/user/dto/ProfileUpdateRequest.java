package com.example.rental_management.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ProfileUpdateRequest(
        @NotBlank(message = "Name is required")
        @Size(max = 100, message = "Name must be 100 characters or fewer")
        String name,
        @Size(max = 20, message = "Phone must be 20 characters or fewer")
        String phone
) {
}
