package com.example.rental_management.billing.dto;

import com.example.rental_management.billing.entity.ChargeStatus;
import com.example.rental_management.billing.entity.RentCharge;
import com.example.rental_management.billing.service.BillingScheduleCalculator;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;

/**
 * Safe read-only view of a RentCharge. Never exposes JPA entities.
 */
public record RentChargeResponse(
        Long id,
        Long leaseId,
        YearMonth billingPeriod,
        BigDecimal amount,
        BigDecimal paidAmount,
        BigDecimal outstandingAmount,
        LocalDate dueDate,
        ChargeStatus status,
        String displayStatus,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public static RentChargeResponse from(RentCharge rc) {
        BigDecimal paid = rc.getStatus() == ChargeStatus.PAID ? rc.getAmount() : BigDecimal.ZERO;
        return from(rc, paid, LocalDate.now());
    }

    public static RentChargeResponse from(RentCharge rc, BigDecimal paidAmount, LocalDate today) {
        BigDecimal safePaid = paidAmount != null ? paidAmount : BigDecimal.ZERO;
        BigDecimal outstanding = rc.getAmount().subtract(safePaid).max(BigDecimal.ZERO);
        String display = BillingScheduleCalculator.computeDisplayStatus(
                rc.getAmount(), safePaid, rc.getDueDate(), rc.getStatus(), today);
        return new RentChargeResponse(
                rc.getId(),
                rc.getLease().getId(),
                rc.getBillingYearMonth(),
                rc.getAmount(),
                safePaid,
                outstanding,
                rc.getDueDate(),
                rc.getStatus(),
                display,
                rc.getCreatedAt(),
                rc.getUpdatedAt()
        );
    }
}
