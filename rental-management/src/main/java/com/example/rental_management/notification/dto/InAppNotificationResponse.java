package com.example.rental_management.notification.dto;

import com.example.rental_management.notification.entity.InAppNotification;

import java.time.LocalDateTime;

public record InAppNotificationResponse(
        Long id,
        Long recipientId,
        String title,
        String message,
        String notificationType,
        Long rentChargeId,
        Long leaseId,
        String actionUrl,
        boolean isRead,
        LocalDateTime readAt,
        LocalDateTime createdAt
) {
    public static InAppNotificationResponse from(InAppNotification n) {
        return new InAppNotificationResponse(
                n.getId(),
                n.getRecipient().getId(),
                n.getTitle(),
                n.getMessage(),
                n.getNotificationType(),
                n.getRentCharge() != null ? n.getRentCharge().getId() : null,
                n.getLease() != null ? n.getLease().getId() : null,
                n.getActionUrl(),
                n.isRead(),
                n.getReadAt(),
                n.getCreatedAt()
        );
    }
}
