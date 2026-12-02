package com.example.rental_management.invitation.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AcceptInvitationByCodeRequest(
        @NotBlank(message = "Invite code is required")
        @Size(max = 24)
        String inviteCode,

        @NotBlank(message = "Passcode is required")
        @Size(min = 4, max = 20)
        String passcode,

        @Size(max = 320)
        String email,

        @Size(max = 100)
        String name,

        @Size(max = 100)
        String password,

        @Size(max = 20)
        String phone,

        // Optional Google ID token when accepting via Google Sign-In
        String idToken
) {}

