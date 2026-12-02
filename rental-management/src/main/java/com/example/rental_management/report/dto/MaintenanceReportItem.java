package com.example.rental_management.report.dto;

import java.time.LocalDateTime;

public record MaintenanceReportItem(
        Long requestId,
        String propertyName,
        String unitNumber,
        String tenantName,
        String description,
        String priority,
        String status,
        boolean slaBreached,
        LocalDateTime dueAt,
        String assignedStaffName,
        LocalDateTime createdAt,
        LocalDateTime resolvedAt,
        Double resolutionTimeHours
) {}
