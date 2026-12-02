package com.example.rental_management.report.dto;

import java.time.LocalDateTime;

public record ApplicationReportItem(
        Long applicationId,
        String propertyName,
        String unitNumber,
        String tenantName,
        LocalDateTime appliedAt,
        String status
) {}
