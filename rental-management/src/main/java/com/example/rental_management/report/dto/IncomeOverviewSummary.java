package com.example.rental_management.report.dto;

import java.math.BigDecimal;

public record IncomeOverviewSummary(
        BigDecimal rentCollected,
        BigDecimal outstandingRent,
        BigDecimal overdueRent,
        BigDecimal lateFeesAssessed,
        double collectionRate,
        long paymentCount,
        boolean accessRestricted
) {
    public static IncomeOverviewSummary restricted() {
        return new IncomeOverviewSummary(
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                0.0,
                0,
                true
        );
    }
}
