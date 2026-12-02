package com.example.rental_management.billing.dto;

import com.example.rental_management.billing.entity.Payment;
import com.example.rental_management.billing.entity.PaymentStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;

/**
 * Safe payment history & receipt item for tenant and owner views.
 */
public record PaymentHistoryItemResponse(
        Long id,
        Long rentChargeId,
        Long leaseId,
        String propertyName,
        String unitNumber,
        String tenantName,
        YearMonth billingPeriod,
        BigDecimal amount,
        LocalDate paymentDate,
        String paymentMethod,
        PaymentStatus status,
        String reference,
        boolean simulated,
        String gatewayProvider,
        String gatewayOrderId,
        String gatewayPaymentId,
        String refundId,
        LocalDateTime createdAt
) {
    public static PaymentHistoryItemResponse from(Payment p) {
        var rc = p.getRentCharge();
        var lease = rc.getLease();
        return new PaymentHistoryItemResponse(
                p.getId(),
                rc.getId(),
                lease.getId(),
                lease.getUnit().getProperty().getName(),
                lease.getUnit().getUnitNumber(),
                lease.getTenant().getName(),
                rc.getBillingYearMonth(),
                p.getAmount(),
                p.getPaymentDate(),
                p.getPaymentMethod(),
                p.getStatus(),
                p.getReference(),
                p.isSimulated(),
                p.getGatewayProvider(),
                p.getGatewayOrderId(),
                p.getGatewayPaymentId(),
                p.getRefundId(),
                p.getCreatedAt()
        );
    }
}

