package com.example.rental_management.report.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PaymentReportItem(
        Long paymentId,
        LocalDate paymentDate,
        BigDecimal amount,
        String paymentMethod,
        String status,
        String reference,
        String propertyName,
        String unitNumber,
        String tenantName
) {}
