package com.example.rental_management.report.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record OutstandingChargeItem(
        Long chargeId,
        LocalDate billingPeriod,
        LocalDate dueDate,
        BigDecimal amount,
        String status,
        String propertyName,
        String unitNumber,
        String tenantName
) {}
