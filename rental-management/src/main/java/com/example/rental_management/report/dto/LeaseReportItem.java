package com.example.rental_management.report.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record LeaseReportItem(
        Long leaseId,
        String propertyName,
        String unitNumber,
        String tenantName,
        String tenantEmail,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal monthlyRent,
        String status,
        Long daysRemaining
) {}
