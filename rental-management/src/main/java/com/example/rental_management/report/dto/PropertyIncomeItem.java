package com.example.rental_management.report.dto;

import java.math.BigDecimal;

public record PropertyIncomeItem(
        Long propertyId,
        String propertyName,
        String propertyAddress,
        BigDecimal rentCollected,
        long paymentCount,
        BigDecimal lateFees
) {}
