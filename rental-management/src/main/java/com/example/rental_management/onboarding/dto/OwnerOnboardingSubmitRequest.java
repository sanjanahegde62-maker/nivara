package com.example.rental_management.onboarding.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record OwnerOnboardingSubmitRequest(
        @NotBlank(message = "Full name is required")
        @Size(max = 100, message = "Name must be at most 100 characters")
        String name,

        @NotBlank(message = "Email is required")
        @Email(message = "Enter a valid email address")
        @Size(max = 254, message = "Email must be at most 254 characters")
        String email,

        @Size(min = 8, max = 72, message = "Password must be between 8 and 72 characters")
        @Pattern(regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9\\s]).+$",
                message = "Password must include an uppercase letter, a lowercase letter, a number, and a symbol")
        String password,

        @Size(max = 20, message = "Phone must be at most 20 characters")
        String phone,

        @Size(max = 150, message = "Business name must be at most 150 characters")
        String businessName,

        @PositiveOrZero(message = "Property count must be 0 or greater")
        Integer propertyCount,

        @Size(max = 1000, message = "Notes must be at most 1000 characters")
        String notes
) {
}
