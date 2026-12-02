package com.example.rental_management.maintenance.dto;

import java.time.LocalDateTime;

/**
 * Safe read-only view of a MaintenanceRequest. Never exposes JPA entities or sensitive credentials.
 */
public record MaintenanceResponse(
        Long id,
        Long unitId,
        String unitNumber,
        Long propertyId,
        String propertyName,
        Long tenantId,
        String tenantName,
        Long assignedStaffId,
        String assignedStaffName,
        String description,
        String priority,
        String status,
        LocalDateTime dueAt,
        boolean slaBreached,
        LocalDateTime resolvedAt,
        LocalDateTime closedAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
