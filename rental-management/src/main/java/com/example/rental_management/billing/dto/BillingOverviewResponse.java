package com.example.rental_management.billing.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Role-aware Rent & Payments overview for Tenant and Owner/Manager dashboards.
 */
public record BillingOverviewResponse(
        String role,
        BigDecimal monthlyRentOrExpected,
        BigDecimal currentMonthCharge,
        BigDecimal amountPaidThisMonth,
        BigDecimal totalOutstanding,
        BigDecimal overdueAmount,
        int partiallyPaidCount,
        int upcomingDueCount,
        LocalDate nextDueDate,
        String paymentStatus,
        List<LeaseBillingRow> leases,
        List<RentChargeResponse> charges,
        List<PaymentHistoryItemResponse> payments
) {
    public record LeaseBillingRow(
            Long leaseId,
            String tenantName,
            String propertyName,
            String unitNumber,
            BigDecimal monthlyRent,
            Integer rentDueDay,
            LocalDate dueDate,
            BigDecimal currentMonthCharge,
            BigDecimal amountPaid,
            BigDecimal outstandingAmount,
            String paymentStatus,
            Long currentChargeId
    ) {}
}

