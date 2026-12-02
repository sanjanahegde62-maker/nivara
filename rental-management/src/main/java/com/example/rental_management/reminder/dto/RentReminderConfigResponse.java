package com.example.rental_management.reminder.dto;

import com.example.rental_management.reminder.entity.RentReminderConfig;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record RentReminderConfigResponse(
        Long id,
        Long leaseId,
        Long propertyId,
        String propertyName,
        String unitNumber,
        String tenantName,
        int daysBeforeDue,
        String customMessage,
        boolean active,
        BigDecimal monthlyRent,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public static RentReminderConfigResponse from(RentReminderConfig c) {
        var lease = c.getLease();
        var unit = lease.getUnit();
        var property = c.getProperty();
        var tenant = lease.getTenant();

        return new RentReminderConfigResponse(
                c.getId(),
                lease.getId(),
                property.getId(),
                property.getName(),
                unit != null ? unit.getUnitNumber() : "",
                tenant != null ? tenant.getName() : "",
                c.getDaysBeforeDue(),
                c.getCustomMessage(),
                c.isActive(),
                lease.getMonthlyRent(),
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }
}
