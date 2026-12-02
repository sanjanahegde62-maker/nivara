package com.example.rental_management.onboarding.dto;

public record OnboardingStatusResponse(
        boolean hasOwner,
        boolean setupRequired
) {
}
