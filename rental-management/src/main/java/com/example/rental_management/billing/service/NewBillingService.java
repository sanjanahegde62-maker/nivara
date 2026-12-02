package com.example.rental_management.billing.service;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.billing.dto.*;
import com.example.rental_management.billing.entity.*;
import com.example.rental_management.billing.exception.*;
import com.example.rental_management.billing.gateway.RazorpayGatewayClient;
import com.example.rental_management.billing.repository.*;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.property.entity.PropertyManager;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.user.entity.Role;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Core billing workflow service.
 *
 * All operations that mutate more than one row are annotated @Transactional so
 * they succeed or fail atomically.  Read-only methods use readOnly=true for a
 * small performance benefit and to prevent accidental writes inside a query.
 */
@Service
public class NewBillingService {

    private final LeaseRepository leaseRepository;
    private final RentChargeRepository rentChargeRepository;
    private final PaymentRepository paymentRepository;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final PropertyManagerRepository propertyManagerRepository;
    private final RazorpayGatewayClient razorpayGatewayClient;

    @Autowired
    public NewBillingService(
            LeaseRepository leaseRepository,
            RentChargeRepository rentChargeRepository,
            PaymentRepository paymentRepository,
            LedgerEntryRepository ledgerEntryRepository,
            PropertyManagerRepository propertyManagerRepository,
            RazorpayGatewayClient razorpayGatewayClient) {
        this.leaseRepository = leaseRepository;
        this.rentChargeRepository = rentChargeRepository;
        this.paymentRepository = paymentRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.propertyManagerRepository = propertyManagerRepository;
        this.razorpayGatewayClient = razorpayGatewayClient;
    }

    public NewBillingService(
            LeaseRepository leaseRepository,
            RentChargeRepository rentChargeRepository,
            PaymentRepository paymentRepository,
            LedgerEntryRepository ledgerEntryRepository,
            PropertyManagerRepository propertyManagerRepository) {
        this(leaseRepository, rentChargeRepository, paymentRepository, ledgerEntryRepository, propertyManagerRepository, null);
    }

    // ── RENT CHARGES ─────────────────────────────────────────────────────────

    /**
     * Create a rent charge for a lease and billing month.
     * Only OWNER and MANAGER roles may create charges (not TENANT).
     * Rejects duplicate charge for the same lease + billing period at the service level;
     * the database unique constraint is the final safety net.
     */
    @Transactional
    public RentChargeResponse createRentCharge(Long leaseId, YearMonth billingMonth) {
        Lease lease = requireLease(leaseId);

        // Only owners/managers may generate charges
        authorizeChargeCreation(lease);

        if (!"ACTIVE".equals(lease.getStatus())) {
            throw new IllegalStateException(
                    "rent charges can only be created for an active lease");
        }

        LocalDate periodDate = RentCharge.periodFrom(billingMonth);

        if (rentChargeRepository.existsByLeaseIdAndBillingPeriod(leaseId, periodDate)) {
            throw new DuplicateChargeException(
                    "a rent charge already exists for lease " + leaseId
                    + " and billing period " + billingMonth);
        }

        BigDecimal amount = BillingScheduleCalculator.calculateChargeAmount(lease, billingMonth);
        LocalDate dueDate = BillingScheduleCalculator.calculateDueDate(lease, billingMonth);

        RentCharge charge = new RentCharge();
        charge.setLease(lease);
        charge.setBillingPeriod(periodDate);
        charge.setAmount(amount);
        charge.setDueDate(dueDate);
        charge.setStatus(ChargeStatus.PENDING);
        charge = rentChargeRepository.save(charge);

        // Ledger: debit entry for the new charge
        LedgerEntry entry = new LedgerEntry();
        entry.setLease(lease);
        entry.setEntryType(LedgerEntryType.RENT_CHARGE);
        entry.setAmount(charge.getAmount());
        entry.setDescription("Rent charge for " + billingMonth);
        entry.setRentChargeId(charge.getId());
        ledgerEntryRepository.save(entry);

        return RentChargeResponse.from(charge);
    }

    /**
     * Idempotently ensures a RentCharge exists for the current billing month on an ACTIVE lease.
     * Callable by the lease's TENANT, OWNER, or assigned MANAGER so tenants can pay anytime within the month.
     */
    @Transactional
    public RentChargeResponse ensureCurrentMonthCharge(Long leaseId) {
        Lease lease = requireLease(leaseId);
        authorizeLeaseRead(lease);

        if (!"ACTIVE".equalsIgnoreCase(lease.getStatus())) {
            throw new IllegalStateException("rent charges can only be created for an active lease");
        }

        YearMonth currentMonth = YearMonth.now();
        RentCharge charge = ensureChargeForMonthInternal(lease, currentMonth);
        BigDecimal paid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
        return RentChargeResponse.from(charge, paid != null ? paid : BigDecimal.ZERO, LocalDate.now());
    }

    /**
     * System-level helper used by automated schedulers/reminders to ensure a rent charge exists
     * for an active lease and billing month without requiring a user HTTP session.
     */
    @Transactional
    public RentCharge ensureChargeForMonthInternal(Lease lease, YearMonth month) {
        LocalDate periodDate = RentCharge.periodFrom(month);

        RentCharge existing = rentChargeRepository.findByLeaseIdOrderByBillingPeriodDesc(lease.getId()).stream()
                .filter(rc -> rc.getBillingPeriod().equals(periodDate))
                .findFirst()
                .orElse(null);

        if (existing != null) {
            return existing;
        }

        BigDecimal amount = BillingScheduleCalculator.calculateChargeAmount(lease, month);
        LocalDate dueDate = BillingScheduleCalculator.calculateDueDate(lease, month);

        RentCharge charge = new RentCharge();
        charge.setLease(lease);
        charge.setBillingPeriod(periodDate);
        charge.setAmount(amount);
        charge.setDueDate(dueDate);
        charge.setStatus(ChargeStatus.PENDING);
        charge = rentChargeRepository.save(charge);

        LedgerEntry entry = new LedgerEntry();
        entry.setLease(lease);
        entry.setEntryType(LedgerEntryType.RENT_CHARGE);
        entry.setAmount(charge.getAmount());
        entry.setDescription("Rent charge for " + month);
        entry.setRentChargeId(charge.getId());
        ledgerEntryRepository.save(entry);

        return charge;
    }

    /**
     * Return all charges for a lease with the calculated balance summary.
     * Row-level authorisation is enforced: tenants see only their own lease,
     * owners see only leases for their properties, managers only their assignments.
     */
    @Transactional(readOnly = true)
    public LeaseChargesSummary getChargesForLease(Long leaseId) {
        Lease lease = requireLease(leaseId);
        authorizeLeaseRead(lease);

        List<RentCharge> charges =
                rentChargeRepository.findByLeaseIdOrderByBillingPeriodDesc(leaseId);

        LocalDate today = LocalDate.now();
        Map<Long, BigDecimal> paidByCharge = new HashMap<>();
        for (RentCharge rc : charges) {
            BigDecimal paid = paymentRepository.sumCompletedByRentChargeId(rc.getId());
            paidByCharge.put(rc.getId(), paid != null ? paid : BigDecimal.ZERO);
        }

        List<RentChargeResponse> responseList = charges.stream()
                .map(rc -> RentChargeResponse.from(rc, paidByCharge.get(rc.getId()), today))
                .toList();

        // Calculate balance from charges + payments (no mutable balance field)
        BigDecimal totalCharged = charges.stream()
                .map(RentCharge::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalPaid = paidByCharge.values().stream()
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal outstanding = totalCharged.subtract(totalPaid);

        return new LeaseChargesSummary(leaseId, totalCharged, totalPaid, outstanding, responseList);
    }

    // ── PAYMENTS ─────────────────────────────────────────────────────────────

    /**
     * Record a payment against a rent charge.
     *
     * Atomic steps:
     * 1. Load and validate the charge
     * 2. Authorise: only the tenant for this lease may pay
     * 3. Validate the payment amount (positive, not exceeding outstanding)
     * 4. Create the Payment record
     * 5. Update the RentCharge status (PAID when fully settled)
     * 6. Create the ledger credit entry
     */
    @Transactional
    public PaymentResponse recordPayment(PaymentRequest request) {
        if (request.rentChargeId() == null) {
            throw new InvalidBillingRequestException("rentChargeId is required");
        }
        if (request.amount() == null || request.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new InvalidPaymentException("payment amount must be greater than zero");
        }
        if (request.paymentMethod() == null || request.paymentMethod().isBlank()) {
            throw new InvalidBillingRequestException("paymentMethod is required");
        }

        RentCharge charge = rentChargeRepository.findByIdForUpdate(request.rentChargeId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "rent charge not found: " + request.rentChargeId()));

        Lease lease = charge.getLease();

        // Only the tenant who owns this lease may make payments
        authorizeTenantPayment(lease);

        if (request.idempotencyKey() != null && !request.idempotencyKey().isBlank()) {
            Optional<Payment> duplicate = paymentRepository.findByRentChargeIdAndIdempotencyKey(
                    charge.getId(), request.idempotencyKey().trim());
            if (duplicate.isPresent()) {
                return PaymentResponse.from(duplicate.get());
            }
        }

        if (charge.getStatus() == ChargeStatus.PAID) {
            throw new InvalidPaymentException(
                    "charge " + charge.getId() + " is already fully paid");
        }

        // How much has already been paid against this charge?
        BigDecimal alreadyPaid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
        BigDecimal outstanding = charge.getAmount().subtract(alreadyPaid);

        if (request.amount().compareTo(outstanding) > 0) {
            throw new InvalidPaymentException(
                    "payment amount " + request.amount()
                    + " exceeds outstanding balance of " + outstanding);
        }

        // 4. Create payment
        Payment payment = new Payment();
        payment.setRentCharge(charge);
        payment.setAmount(request.amount());
        payment.setPaymentDate(LocalDate.now());
        payment.setPaymentMethod(request.paymentMethod());
        payment.setStatus(PaymentStatus.COMPLETED);
        payment.setReference(request.reference());
        if (request.idempotencyKey() != null && !request.idempotencyKey().isBlank()) {
            payment.setIdempotencyKey(request.idempotencyKey().trim());
        }
        payment.setSimulated(true);
        payment = paymentRepository.save(payment);

        // 5. Update charge status
        BigDecimal newTotalPaid = alreadyPaid.add(request.amount());
        if (newTotalPaid.compareTo(charge.getAmount()) == 0) {
            charge.setStatus(ChargeStatus.PAID);
        }
        // If partial, status stays PENDING (or OVERDUE) — deliberately unchanged
        rentChargeRepository.save(charge);

        // 6. Ledger credit entry
        LedgerEntry entry = new LedgerEntry();
        entry.setLease(lease);
        entry.setEntryType(LedgerEntryType.PAYMENT);
        entry.setAmount(request.amount());
        entry.setDescription("Payment via " + request.paymentMethod()
                + (request.reference() != null ? " ref: " + request.reference() : ""));
        entry.setRentChargeId(charge.getId());
        entry.setPaymentId(payment.getId());
        ledgerEntryRepository.save(entry);

        return PaymentResponse.from(payment);
    }

    @Transactional(readOnly = true)
    public PaymentResponse getPayment(Long paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "payment not found: " + paymentId));

        // Authorise: only roles with access to the lease may read the payment
        authorizeLeaseRead(payment.getRentCharge().getLease());

        return PaymentResponse.from(payment);
    }

    /**
     * Refund/reverse a completed payment (OWNER or assigned MANAGER only).
     * Restores the rent charge status and appends an immutable REFUND ledger entry.
     */
    @Transactional
    public PaymentResponse refundPayment(Long paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("payment not found: " + paymentId));

        final Long chargeId = payment.getRentCharge().getId();
        RentCharge charge = rentChargeRepository.findByIdForUpdate(chargeId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "rent charge not found: " + chargeId));
        Lease lease = charge.getLease();
        authorizeChargeCreation(lease);

        if (payment.getStatus() != PaymentStatus.COMPLETED) {
            throw new InvalidPaymentException("only completed payments can be refunded");
        }

        if ("RAZORPAY".equalsIgnoreCase(payment.getGatewayProvider())
                && payment.getGatewayPaymentId() != null
                && razorpayGatewayClient != null) {
            long paise = payment.getAmountPaise() != null
                    ? payment.getAmountPaise()
                    : payment.getAmount().multiply(BigDecimal.valueOf(100)).longValueExact();
            var refund = razorpayGatewayClient.refundPayment(payment.getGatewayPaymentId(), paise);
            payment.setRefundId(refund.id());
        }

        payment.setStatus(PaymentStatus.REFUNDED);
        payment = paymentRepository.save(payment);

        BigDecimal remainingPaid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
        if (remainingPaid.compareTo(charge.getAmount()) < 0) {
            charge.setStatus(charge.getDueDate().isBefore(LocalDate.now())
                    ? ChargeStatus.OVERDUE : ChargeStatus.PENDING);
            rentChargeRepository.save(charge);
        }

        LedgerEntry refundEntry = new LedgerEntry();
        refundEntry.setLease(lease);
        refundEntry.setEntryType(LedgerEntryType.REFUND);
        refundEntry.setAmount(payment.getAmount());
        refundEntry.setDescription("Refund of payment #" + payment.getId());
        refundEntry.setRentChargeId(charge.getId());
        refundEntry.setPaymentId(payment.getId());
        ledgerEntryRepository.save(refundEntry);

        return PaymentResponse.from(payment);
    }

    @Transactional(readOnly = true)
    public List<PaymentHistoryItemResponse> getPaymentsForLease(Long leaseId) {
        Lease lease = requireLease(leaseId);
        authorizeLeaseRead(lease);
        return paymentRepository.findByLeaseIdOrderByPaymentDateDesc(leaseId)
                .stream()
                .map(PaymentHistoryItemResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PaymentHistoryItemResponse> getMyPayments() {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        List<Payment> payments = switch (role) {
            case TENANT -> paymentRepository.findAllByTenant(userId);
            case OWNER -> paymentRepository.findAllByOwner(userId);
            case MANAGER -> paymentRepository.findAllByManager(userId);
            case ADMIN, MAINTENANCE_STAFF -> throw new BillingAccessDeniedException(
                    "administrators and maintenance staff do not have access to billing");
        };
        return payments.stream().map(PaymentHistoryItemResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public BillingOverviewResponse getBillingOverview() {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        LocalDate today = LocalDate.now();
        YearMonth currentMonth = YearMonth.from(today);

        List<Lease> leases = switch (role) {
            case TENANT -> leaseRepository.findByTenantId(userId);
            case OWNER -> leaseRepository.findByPropertyOwnerId(userId);
            case MANAGER -> leaseRepository.findByManagerId(userId);
            case ADMIN, MAINTENANCE_STAFF -> throw new BillingAccessDeniedException(
                    "administrators and maintenance staff do not have access to billing");
        };

        List<Lease> activeLeases = leases.stream()
                .filter(l -> "ACTIVE".equalsIgnoreCase(l.getStatus()))
                .toList();

        BigDecimal monthlyRentOrExpected = BigDecimal.ZERO;
        BigDecimal currentMonthChargeTotal = BigDecimal.ZERO;
        BigDecimal amountPaidThisMonth = BigDecimal.ZERO;
        BigDecimal totalOutstanding = BigDecimal.ZERO;
        BigDecimal overdueAmount = BigDecimal.ZERO;
        int partiallyPaidCount = 0;
        int upcomingDueCount = 0;
        LocalDate earliestNextDue = null;

        List<BillingOverviewResponse.LeaseBillingRow> leaseRows = new java.util.ArrayList<>();
        List<RentChargeResponse> allChargeResponses = new java.util.ArrayList<>();

        for (Lease lease : activeLeases) {
            monthlyRentOrExpected = monthlyRentOrExpected.add(lease.getMonthlyRent());
            List<RentCharge> charges = rentChargeRepository.findByLeaseIdOrderByBillingPeriodDesc(lease.getId());

            Map<Long, BigDecimal> paidByCharge = new HashMap<>();
            BigDecimal leaseOutstanding = BigDecimal.ZERO;
            BigDecimal leaseCurrentCharge = BigDecimal.ZERO;
            BigDecimal leasePaidThisMonth = BigDecimal.ZERO;
            Long currentChargeId = null;
            RentCharge currentPeriodCharge = null;

            for (RentCharge rc : charges) {
                BigDecimal paid = paymentRepository.sumCompletedByRentChargeId(rc.getId());
                if (paid == null) paid = BigDecimal.ZERO;
                paidByCharge.put(rc.getId(), paid);

                RentChargeResponse resp = RentChargeResponse.from(rc, paid, today);
                allChargeResponses.add(resp);

                BigDecimal out = resp.outstandingAmount();
                leaseOutstanding = leaseOutstanding.add(out);
                totalOutstanding = totalOutstanding.add(out);

                if ("OVERDUE".equals(resp.displayStatus())) {
                    overdueAmount = overdueAmount.add(out);
                } else if ("PARTIALLY_PAID".equals(resp.displayStatus())) {
                    partiallyPaidCount++;
                } else if ("UPCOMING".equals(resp.displayStatus()) || "DUE".equals(resp.displayStatus())) {
                    upcomingDueCount++;
                }

                if (rc.getBillingYearMonth().equals(currentMonth)) {
                    currentPeriodCharge = rc;
                    currentChargeId = rc.getId();
                    leaseCurrentCharge = leaseCurrentCharge.add(rc.getAmount());
                    leasePaidThisMonth = leasePaidThisMonth.add(paid);
                }
            }

            currentMonthChargeTotal = currentMonthChargeTotal.add(leaseCurrentCharge);
            amountPaidThisMonth = amountPaidThisMonth.add(leasePaidThisMonth);

            LocalDate nextDue = BillingScheduleCalculator.calculateNextDueDate(
                    lease, charges, paidByCharge, today);
            if (nextDue != null && (earliestNextDue == null || nextDue.isBefore(earliestNextDue))) {
                earliestNextDue = nextDue;
            }

            String leaseStatus;
            if (currentPeriodCharge != null) {
                leaseStatus = BillingScheduleCalculator.computeDisplayStatus(
                        currentPeriodCharge.getAmount(),
                        paidByCharge.getOrDefault(currentPeriodCharge.getId(), BigDecimal.ZERO),
                        currentPeriodCharge.getDueDate(),
                        currentPeriodCharge.getStatus(),
                        today);
            } else if (leaseOutstanding.compareTo(BigDecimal.ZERO) > 0) {
                leaseStatus = "OVERDUE";
            } else {
                leaseStatus = (nextDue != null && !nextDue.isAfter(today)) ? "DUE" : "UPCOMING";
            }

            leaseRows.add(new BillingOverviewResponse.LeaseBillingRow(
                    lease.getId(),
                    lease.getTenant().getName(),
                    lease.getUnit().getProperty().getName(),
                    lease.getUnit().getUnitNumber(),
                    lease.getMonthlyRent(),
                    BillingScheduleCalculator.resolveRentDueDay(lease),
                    currentPeriodCharge != null ? currentPeriodCharge.getDueDate() : nextDue,
                    leaseCurrentCharge,
                    leasePaidThisMonth,
                    leaseOutstanding,
                    leaseStatus,
                    currentChargeId
            ));
        }

        String overallStatus;
        if (overdueAmount.compareTo(BigDecimal.ZERO) > 0) {
            overallStatus = "OVERDUE";
        } else if (partiallyPaidCount > 0 || (amountPaidThisMonth.compareTo(BigDecimal.ZERO) > 0 && totalOutstanding.compareTo(BigDecimal.ZERO) > 0)) {
            overallStatus = "PARTIALLY_PAID";
        } else if (totalOutstanding.compareTo(BigDecimal.ZERO) > 0) {
            overallStatus = (earliestNextDue != null && !earliestNextDue.isAfter(today)) ? "DUE" : "UPCOMING";
        } else if (currentMonthChargeTotal.compareTo(BigDecimal.ZERO) > 0) {
            overallStatus = "PAID";
        } else {
            overallStatus = (earliestNextDue != null && !earliestNextDue.isAfter(today)) ? "DUE" : "UPCOMING";
        }

        List<PaymentHistoryItemResponse> payments = getMyPayments();

        return new BillingOverviewResponse(
                role.name(),
                monthlyRentOrExpected,
                currentMonthChargeTotal,
                amountPaidThisMonth,
                totalOutstanding,
                overdueAmount,
                partiallyPaidCount,
                upcomingDueCount,
                earliestNextDue,
                overallStatus,
                leaseRows,
                allChargeResponses,
                payments
        );
    }

    // ── LEDGER ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<LedgerEntryResponse> getLedger(Long leaseId) {
        Lease lease = requireLease(leaseId);
        authorizeLeaseRead(lease);

        return ledgerEntryRepository.findByLeaseIdOrderByCreatedAtAsc(leaseId)
                .stream()
                .map(LedgerEntryResponse::from)
                .toList();
    }

    // ── LATE FEES ────────────────────────────────────────────────────────────

    /**
     * Mark overdue charges and add a late-fee ledger entry.
     * Designed to be called from a scheduler — does NOT require an authenticated user.
     * The fee is 1 % of the outstanding balance per day overdue.
     * The original charge amount is never modified.
     */
    @Transactional
    public void applyLateFees() {
        List<RentCharge> overdue = rentChargeRepository.findChargesToMarkOverdue(LocalDate.now());

        for (RentCharge charge : overdue) {
            charge.setStatus(ChargeStatus.OVERDUE);
            rentChargeRepository.save(charge);

            BigDecimal alreadyPaid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
            BigDecimal outstanding = charge.getAmount().subtract(alreadyPaid);

            if (outstanding.compareTo(BigDecimal.ZERO) <= 0) {
                continue; // fully paid edge case
            }

            long overdueDays = java.time.temporal.ChronoUnit.DAYS
                    .between(charge.getDueDate(), LocalDate.now());

            if (overdueDays <= 0) {
                continue; // due date is today — no days elapsed yet
            }

            BigDecimal lateFee = outstanding
                    .multiply(new BigDecimal("0.01"))
                    .multiply(BigDecimal.valueOf(overdueDays));

            LedgerEntry feeEntry = new LedgerEntry();
            feeEntry.setLease(charge.getLease());
            feeEntry.setEntryType(LedgerEntryType.LATE_FEE);
            feeEntry.setAmount(lateFee);
            feeEntry.setDescription("Late fee: " + overdueDays + " day(s) overdue on charge "
                    + charge.getId());
            feeEntry.setRentChargeId(charge.getId());
            ledgerEntryRepository.save(feeEntry);
        }
    }

    // ── AUTHORIZATION ────────────────────────────────────────────────────────

    /**
     * Only OWNER and MANAGER may create rent charges.
     */
    private void authorizeChargeCreation(Lease lease) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        switch (role) {
            case OWNER -> {
                if (!userId.equals(lease.getUnit().getProperty().getOwner().getId())) {
                    throw new BillingAccessDeniedException(
                            "owner is not authorised to manage this lease");
                }
            }
            case MANAGER -> {
                Long propertyId = lease.getUnit().getProperty().getId();
                propertyManagerRepository.findByPropertyIdAndManagerId(propertyId, userId)
                        .orElseThrow(() -> new BillingAccessDeniedException(
                                "manager is not assigned to this property"));
            }
            default -> throw new BillingAccessDeniedException(
                    "only OWNER or MANAGER may create rent charges");
        }
    }

    /**
     * Row-level read authorisation.
     * TENANT: may only read their own lease.
     * OWNER: may only read leases for properties they own.
     * MANAGER: may only read leases for properties assigned to them.
     * MAINTENANCE_STAFF: denied.
     */
    private void authorizeLeaseRead(Lease lease) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        switch (role) {
            case TENANT -> {
                if (!userId.equals(lease.getTenant().getId())) {
                    throw new BillingAccessDeniedException(
                            "tenant is not authorised to access this lease billing");
                }
            }
            case OWNER -> {
                if (!userId.equals(lease.getUnit().getProperty().getOwner().getId())) {
                    throw new BillingAccessDeniedException(
                            "owner is not authorised to access this lease billing");
                }
            }
            case MANAGER -> {
                Long propertyId = lease.getUnit().getProperty().getId();
                propertyManagerRepository.findByPropertyIdAndManagerId(propertyId, userId)
                        .orElseThrow(() -> new BillingAccessDeniedException(
                                "manager is not assigned to this property"));
            }
            case ADMIN, MAINTENANCE_STAFF -> throw new BillingAccessDeniedException(
                    "administrators and maintenance staff do not have access to billing");
        }
    }

    /**
     * A payment may only be submitted by the tenant who owns the lease.
     * Owners and managers may not submit payments on behalf of tenants.
     */
    private void authorizeTenantPayment(Lease lease) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        if (role != Role.TENANT) {
            throw new BillingAccessDeniedException(
                    "only the tenant may submit a payment");
        }
        if (!userId.equals(lease.getTenant().getId())) {
            throw new BillingAccessDeniedException(
                    "tenant is not authorised to pay charges for this lease");
        }
    }

    // ── HELPERS ──────────────────────────────────────────────────────────────

    private Lease requireLease(Long leaseId) {
        return leaseRepository.findById(leaseId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "lease not found: " + leaseId));
    }
}
