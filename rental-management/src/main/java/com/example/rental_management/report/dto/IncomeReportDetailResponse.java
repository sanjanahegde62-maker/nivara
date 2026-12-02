package com.example.rental_management.report.dto;

import java.util.List;

public record IncomeReportDetailResponse(
        IncomeOverviewSummary summary,
        List<PropertyIncomeItem> propertyBreakdown,
        List<PaymentReportItem> recentPayments,
        List<OutstandingChargeItem> outstandingCharges
) {}
