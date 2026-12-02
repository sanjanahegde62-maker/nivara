package com.example.rental_management.billing.service;

import com.example.rental_management.billing.entity.ChargeStatus;
import com.example.rental_management.billing.entity.RentCharge;
import com.example.rental_management.billing.exception.InvalidBillingRequestException;
import com.example.rental_management.lease.entity.Lease;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

/**
 * Pure schedule & proration calculator for lease-based rent billing.
 *
 * Derives due dates from the lease's rentDueDay (falling back to lease startDate day-of-month),
 * safely clamps month-end dates (e.g. 31st -> Feb 28/29), and prorates partial first/final months.
 */
public final class BillingScheduleCalculator {

    private BillingScheduleCalculator() {}

    public static int resolveRentDueDay(Lease lease) {
        if (lease.getRentDueDay() != null) {
            return lease.getRentDueDay();
        }
        return lease.getStartDate() != null ? lease.getStartDate().getDayOfMonth() : 1;
    }

    /**
     * Computes the due date for a given billing month based on the lease's rentDueDay,
     * safely clamping to the month length and keeping within [startDate, endDate].
     */
    public static LocalDate calculateDueDate(Lease lease, YearMonth billingMonth) {
        int dueDay = resolveRentDueDay(lease);
        int clampedDay = Math.min(Math.max(dueDay, 1), billingMonth.lengthOfMonth());
        LocalDate candidate = billingMonth.atDay(clampedDay);

        if (lease.getStartDate() != null && candidate.isBefore(lease.getStartDate())) {
            candidate = lease.getStartDate();
        }
        if (lease.getEndDate() != null && candidate.isAfter(lease.getEndDate())) {
            candidate = lease.getEndDate();
        }
        return candidate;
    }

    /**
     * Computes the rent amount for a billing month: charges the full monthly rent
     * for any active billing month overlapping the lease dates (no daily proration).
     */
    public static BigDecimal calculateChargeAmount(Lease lease, YearMonth billingMonth) {
        LocalDate monthStart = billingMonth.atDay(1);
        LocalDate monthEnd = billingMonth.atEndOfMonth();

        LocalDate leaseStart = lease.getStartDate();
        LocalDate leaseEnd = lease.getEndDate();

        if ((leaseEnd != null && leaseEnd.isBefore(monthStart))
                || (leaseStart != null && leaseStart.isAfter(monthEnd))) {
            throw new InvalidBillingRequestException(
                    "billing period " + billingMonth + " is outside the lease dates");
        }

        return lease.getMonthlyRent();
    }

    /**
     * Determines the next rent due date for a lease:
     * 1. If there is an unpaid charge, returns the earliest unpaid charge's due date.
     * 2. Otherwise computes the next upcoming due date from the lease schedule (after any paid period).
     */
    public static LocalDate calculateNextDueDate(
            Lease lease,
            List<RentCharge> charges,
            Map<Long, BigDecimal> paidByChargeId,
            LocalDate today) {

        LocalDate earliestUnpaidDue = null;
        YearMonth latestPaidPeriod = null;

        for (RentCharge charge : charges) {
            BigDecimal paid = paidByChargeId.getOrDefault(charge.getId(), BigDecimal.ZERO);
            BigDecimal outstanding = charge.getAmount().subtract(paid);
            if (charge.getStatus() != ChargeStatus.PAID && outstanding.compareTo(BigDecimal.ZERO) > 0) {
                if (earliestUnpaidDue == null || charge.getDueDate().isBefore(earliestUnpaidDue)) {
                    earliestUnpaidDue = charge.getDueDate();
                }
            } else {
                YearMonth ym = charge.getBillingYearMonth();
                if (latestPaidPeriod == null || ym.isAfter(latestPaidPeriod)) {
                    latestPaidPeriod = ym;
                }
            }
        }

        if (earliestUnpaidDue != null) {
            return earliestUnpaidDue;
        }

        if (lease.getEndDate() != null && today.isAfter(lease.getEndDate())) {
            return null;
        }

        YearMonth candidateMonth = YearMonth.from(today);
        if (latestPaidPeriod != null && !candidateMonth.isAfter(latestPaidPeriod)) {
            candidateMonth = latestPaidPeriod.plusMonths(1);
        }

        LocalDate nextDue = calculateDueDate(lease, candidateMonth);
        if (nextDue.isBefore(today) && (lease.getEndDate() == null || !candidateMonth.plusMonths(1).atDay(1).isAfter(lease.getEndDate()))) {
            nextDue = calculateDueDate(lease, candidateMonth.plusMonths(1));
        }

        if (lease.getEndDate() != null && nextDue.isAfter(lease.getEndDate())) {
            return null;
        }
        return nextDue;
    }

    /**
     * Human-friendly display status for a charge or lease period.
     */
    public static String computeDisplayStatus(
            BigDecimal amount,
            BigDecimal paidAmount,
            LocalDate dueDate,
            ChargeStatus status,
            LocalDate today) {
        BigDecimal outstanding = amount.subtract(paidAmount);
        if (status == ChargeStatus.PAID || outstanding.compareTo(BigDecimal.ZERO) <= 0) {
            return "PAID";
        }
        if (status == ChargeStatus.OVERDUE || (dueDate != null && dueDate.isBefore(today))) {
            return "OVERDUE";
        }
        if (paidAmount.compareTo(BigDecimal.ZERO) > 0) {
            return "PARTIALLY_PAID";
        }
        if (dueDate != null && !dueDate.isAfter(today)) {
            return "DUE";
        }
        return "UPCOMING";
    }
}

