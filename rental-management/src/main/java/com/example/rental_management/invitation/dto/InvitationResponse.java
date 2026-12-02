package com.example.rental_management.invitation.dto;

import com.example.rental_management.invitation.entity.StaffInvitation;
import com.example.rental_management.user.entity.Role;
import java.time.LocalDateTime;

public record InvitationResponse(
        Long id,
        String email,
        Role role,
        Long propertyId,
        String propertyName,
        Long invitedById,
        String invitedByName,
        String status, // PENDING, ACCEPTED, EXPIRED
        LocalDateTime expiresAt,
        LocalDateTime createdAt,
        LocalDateTime usedAt,
        String token,      // Only populated upon invitation creation
        String inviteCode, // Unique human-readable code (e.g. NIV-XXXX-XXXX)
        String passcode    // 6-digit passcode protecting the code (only populated upon creation)
) {
    public static InvitationResponse from(StaffInvitation inv, String rawToken) {
        return from(inv, rawToken, null);
    }

    public static InvitationResponse from(StaffInvitation inv, String rawToken, String rawPasscode) {
        String status;
        if (inv.isUsed()) {
            status = "ACCEPTED";
        } else if (inv.isExpired()) {
            status = "EXPIRED";
        } else {
            status = "PENDING";
        }

        return new InvitationResponse(
                inv.getId(),
                inv.getEmail(),
                inv.getRole(),
                inv.getProperty() != null ? inv.getProperty().getId() : null,
                inv.getProperty() != null ? inv.getProperty().getName() : null,
                inv.getInvitedBy() != null ? inv.getInvitedBy().getId() : null,
                inv.getInvitedBy() != null ? inv.getInvitedBy().getName() : null,
                status,
                inv.getExpiresAt(),
                inv.getCreatedAt(),
                inv.getUsedAt(),
                rawToken,
                inv.getInviteCode(),
                rawPasscode
        );
    }
}
