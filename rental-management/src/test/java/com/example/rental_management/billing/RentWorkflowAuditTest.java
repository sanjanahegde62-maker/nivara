package com.example.rental_management.billing;

import com.example.rental_management.application.entity.Application;
import com.example.rental_management.application.repository.ApplicationRepository;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.billing.dto.BillingOverviewResponse;
import com.example.rental_management.billing.dto.LeaseChargesSummary;
import com.example.rental_management.billing.dto.PaymentRequest;
import com.example.rental_management.billing.dto.PaymentResponse;
import com.example.rental_management.billing.dto.RentChargeResponse;
import com.example.rental_management.billing.entity.ChargeStatus;
import com.example.rental_management.billing.entity.Payment;
import com.example.rental_management.billing.entity.PaymentStatus;
import com.example.rental_management.billing.entity.RentCharge;
import com.example.rental_management.billing.exception.BillingAccessDeniedException;
import com.example.rental_management.billing.exception.DuplicateChargeException;
import com.example.rental_management.billing.repository.PaymentRepository;
import com.example.rental_management.billing.repository.RentChargeRepository;
import com.example.rental_management.billing.service.BillingScheduleCalculator;
import com.example.rental_management.billing.service.NewBillingService;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.notification.entity.InAppNotification;
import com.example.rental_management.notification.repository.InAppNotificationRepository;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.reminder.service.RentReminderService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@Transactional
class RentWorkflowAuditTest {

    @Autowired MockMvc mockMvc;
    @Autowired JwtService jwtService;
    @Autowired NewBillingService billingService;
    @Autowired RentReminderService reminderService;
    @Autowired RentChargeRepository rentChargeRepository;
    @Autowired PaymentRepository paymentRepository;
    @Autowired InAppNotificationRepository notificationRepository;
    @Autowired UserRepository userRepository;
    @Autowired PropertyRepository propertyRepository;
    @Autowired UnitRepository unitRepository;
    @Autowired ApplicationRepository applicationRepository;
    @Autowired LeaseRepository leaseRepository;
    @Autowired PasswordEncoder passwordEncoder;

    private void auth(User user) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        user.getId().toString(), null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())))
        );
    }

    @AfterEach
    void clearAuth() {
        SecurityContextHolder.clearContext();
    }

    private User saveUser(Role role, String tag) {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        User u = new User();
        u.setName(tag + "-" + uid);
        u.setEmail(tag.toLowerCase() + "-" + uid + "@test.example");
        u.setPasswordHash(passwordEncoder.encode("TestPass1!"));
        u.setRole(role);
        u.setStatus("ACTIVE");
        LocalDateTime now = LocalDateTime.now();
        u.setCreatedAt(now);
        u.setUpdatedAt(now);
        return userRepository.save(u);
    }

    private Lease createLeaseWithRentAndDueDay(
            User owner, User tenant, BigDecimal rent, LocalDate start, LocalDate end, Integer dueDay) {
        Property prop = new Property();
        prop.setOwner(owner);
        prop.setName("Prop-" + UUID.randomUUID().toString().substring(0, 6));
        prop.setAddress("123 Main St");
        prop.setPropertyType("APARTMENT");
        prop = propertyRepository.save(prop);

        Unit unit = new Unit();
        unit.setProperty(prop);
        unit.setUnitNumber("U-" + UUID.randomUUID().toString().substring(0, 4));
        unit.setUnitType("2BHK");
        unit.setMonthlyRent(rent);
        unit.setStatus("OCCUPIED");
        unit = unitRepository.save(unit);

        Application app = new Application();
        app.setUnit(unit);
        app.setTenant(tenant);
        app.setStatus("APPROVED");
        app.setAppliedAt(LocalDateTime.now());
        app.setReviewedAt(LocalDateTime.now());
        app = applicationRepository.save(app);

        Lease lease = new Lease();
        lease.setApplication(app);
        lease.setTenant(tenant);
        lease.setUnit(unit);
        lease.setStartDate(start);
        lease.setEndDate(end);
        lease.setMonthlyRent(rent);
        lease.setRentDueDay(dueDay);
        lease.setStatus("ACTIVE");
        return leaseRepository.save(lease);
    }

    // 1. Rent charge generated for the correct lease and billing period (with lease due day)
    @Test
    void rentCharge_generatedForCorrectLeasePeriodAndDueDay() {
        User owner = saveUser(Role.OWNER, "owner");
        User tenant = saveUser(Role.TENANT, "tenant");
        Lease lease = createLeaseWithRentAndDueDay(
                owner, tenant, new BigDecimal("25000.00"),
                LocalDate.of(2026, 10, 1), LocalDate.of(2027, 9, 30), 27);

        auth(owner);
        RentChargeResponse charge = billingService.createRentCharge(lease.getId(), YearMonth.of(2026, 11));

        assertThat(charge.leaseId()).isEqualTo(lease.getId());
        assertThat(charge.billingPeriod()).isEqualTo(YearMonth.of(2026, 11));
        assertThat(charge.amount()).isEqualByComparingTo("25000.00");
        assertThat(charge.dueDate()).isEqualTo(LocalDate.of(2026, 11, 27));
    }

    // 2. Duplicate rent charge prevention
    @Test
    void duplicateRentCharge_isPrevented() {
        User owner = saveUser(Role.OWNER, "owner");
        User tenant = saveUser(Role.TENANT, "tenant");
        Lease lease = createLeaseWithRentAndDueDay(
                owner, tenant, new BigDecimal("25000.00"),
                LocalDate.of(2026, 1, 1), LocalDate.of(2027, 12, 31), 5);

        auth(owner);
        billingService.createRentCharge(lease.getId(), YearMonth.of(2026, 11));

        assertThatThrownBy(() -> billingService.createRentCharge(lease.getId(), YearMonth.of(2026, 11)))
                .isInstanceOf(DuplicateChargeException.class);
    }

    // 3, 4, 5, 6. Full payment, partial payment, remaining balance, and multiple payments settling one charge
    @Test
    void partialAndMultiplePayments_settleChargeAndCalculateBalancesCorrectly() {
        User owner = saveUser(Role.OWNER, "owner");
        User tenant = saveUser(Role.TENANT, "tenant");
        Lease lease = createLeaseWithRentAndDueDay(
                owner, tenant, new BigDecimal("25000.00"),
                LocalDate.of(2026, 1, 1), LocalDate.of(2027, 12, 31), 27);

        auth(owner);
        RentChargeResponse charge = billingService.createRentCharge(lease.getId(), YearMonth.of(2026, 11));

        auth(tenant);
        // Partial payment ₹12,000
        billingService.recordPayment(new PaymentRequest(charge.id(), new BigDecimal("12000.00"), "UPI", "UPI-1"));
        LeaseChargesSummary afterPartial = billingService.getChargesForLease(lease.getId());
        assertThat(afterPartial.totalCharged()).isEqualByComparingTo("25000.00");
        assertThat(afterPartial.totalPaid()).isEqualByComparingTo("12000.00");
        assertThat(afterPartial.outstandingBalance()).isEqualByComparingTo("13000.00");
        assertThat(afterPartial.charges().get(0).status()).isEqualTo(ChargeStatus.PENDING);

        // Second payment ₹13,000 settles the charge
        billingService.recordPayment(new PaymentRequest(charge.id(), new BigDecimal("13000.00"), "UPI", "UPI-2"));
        LeaseChargesSummary afterFull = billingService.getChargesForLease(lease.getId());
        assertThat(afterFull.totalPaid()).isEqualByComparingTo("25000.00");
        assertThat(afterFull.outstandingBalance()).isEqualByComparingTo("0.00");
        assertThat(afterFull.charges().get(0).status()).isEqualTo(ChargeStatus.PAID);
        assertThat(afterFull.charges().get(0).displayStatus()).isEqualTo("PAID");
    }

    // 7. Failed / pending / refunded payment does not reduce outstanding balance
    @Test
    void failedAndPendingPayments_doNotReduceOutstandingBalance() {
        User owner = saveUser(Role.OWNER, "owner");
        User tenant = saveUser(Role.TENANT, "tenant");
        Lease lease = createLeaseWithRentAndDueDay(
                owner, tenant, new BigDecimal("25000.00"),
                LocalDate.of(2026, 1, 1), LocalDate.of(2027, 12, 31), 27);

        auth(owner);
        RentChargeResponse chargeResp = billingService.createRentCharge(lease.getId(), YearMonth.of(2026, 11));
        RentCharge charge = rentChargeRepository.findById(chargeResp.id()).orElseThrow();

        Payment failed = new Payment();
        failed.setRentCharge(charge);
        failed.setAmount(new BigDecimal("25000.00"));
        failed.setPaymentDate(LocalDate.of(2026, 11, 27));
        failed.setPaymentMethod("UPI");
        failed.setStatus(PaymentStatus.FAILED);
        paymentRepository.save(failed);

        Payment pending = new Payment();
        pending.setRentCharge(charge);
        pending.setAmount(new BigDecimal("10000.00"));
        pending.setPaymentDate(LocalDate.of(2026, 11, 27));
        pending.setPaymentMethod("BANK_TRANSFER");
        pending.setStatus(PaymentStatus.PENDING);
        paymentRepository.save(pending);

        auth(tenant);
        LeaseChargesSummary summary = billingService.getChargesForLease(lease.getId());
        assertThat(summary.totalPaid()).isEqualByComparingTo("0.00");
        assertThat(summary.outstandingBalance()).isEqualByComparingTo("25000.00");
    }

    // 8. Correct next rent due date (27 Nov paid -> 27 Dec; 31st clamped safely in Feb)
    @Test
    void nextRentDueDate_followsLeaseDueDayAndClampsMonthEnd() {
        User owner = saveUser(Role.OWNER, "owner");
        User tenant = saveUser(Role.TENANT, "tenant");
        Lease lease = createLeaseWithRentAndDueDay(
                owner, tenant, new BigDecimal("25000.00"),
                LocalDate.of(2026, 10, 27), LocalDate.of(2027, 10, 26), 27);

        auth(owner);
        RentChargeResponse novCharge = billingService.createRentCharge(lease.getId(), YearMonth.of(2026, 11));
        auth(tenant);
        billingService.recordPayment(new PaymentRequest(novCharge.id(), new BigDecimal("25000.00"), "UPI", "PAY-NOV"));

        RentCharge chargeEntity = rentChargeRepository.findById(novCharge.id()).orElseThrow();
        LocalDate nextDue = BillingScheduleCalculator.calculateNextDueDate(
                lease,
                List.of(chargeEntity),
                Map.of(chargeEntity.getId(), new BigDecimal("25000.00")),
                LocalDate.of(2026, 11, 27));
        assertThat(nextDue).isEqualTo(LocalDate.of(2026, 12, 27));

        // Month-end clamping: dueDay 31 in Feb 2026 -> Feb 28
        Lease endOfMonthLease = createLeaseWithRentAndDueDay(
                owner, saveUser(Role.TENANT, "t31"), new BigDecimal("18000.00"),
                LocalDate.of(2026, 1, 31), LocalDate.of(2027, 1, 30), 31);
        assertThat(BillingScheduleCalculator.calculateDueDate(endOfMonthLease, YearMonth.of(2026, 2)))
                .isEqualTo(LocalDate.of(2026, 2, 28));
    }

    // 9, 10, 11. Paid charge skips reminders, reminder goes only to correct tenant, no duplicates
    @Test
    void rentReminders_onlySentToCorrectUnpaidTenantWithoutDuplicates() {
        User owner = saveUser(Role.OWNER, "owner");
        User tenantA = saveUser(Role.TENANT, "tenantA");
        User tenantB = saveUser(Role.TENANT, "tenantB");

        Lease leaseA = createLeaseWithRentAndDueDay(
                owner, tenantA, new BigDecimal("25000.00"),
                LocalDate.of(2026, 1, 1), LocalDate.of(2027, 12, 31), 27);
        Lease leaseB = createLeaseWithRentAndDueDay(
                owner, tenantB, new BigDecimal("20000.00"),
                LocalDate.of(2026, 1, 1), LocalDate.of(2027, 12, 31), 27);

        auth(owner);
        RentChargeResponse chargeA = billingService.createRentCharge(leaseA.getId(), YearMonth.of(2026, 12));
        RentChargeResponse chargeB = billingService.createRentCharge(leaseB.getId(), YearMonth.of(2026, 12));

        // Tenant B pays before reminder
        auth(tenantB);
        billingService.recordPayment(new PaymentRequest(chargeB.id(), new BigDecimal("20000.00"), "UPI", "B-PAID"));

        // Run reminders on Dec 25 (2 days before Dec 27)
        int firstRun = reminderService.processDueReminders(LocalDate.of(2026, 12, 25));
        int secondRun = reminderService.processDueReminders(LocalDate.of(2026, 12, 25));

        assertThat(firstRun).isGreaterThanOrEqualTo(1);
        assertThat(secondRun).isEqualTo(0);

        List<InAppNotification> tenantANotifs = notificationRepository.findByRecipientIdOrderByCreatedAtDesc(tenantA.getId());
        List<InAppNotification> tenantBNotifs = notificationRepository.findByRecipientIdOrderByCreatedAtDesc(tenantB.getId());
        List<InAppNotification> ownerNotifs = notificationRepository.findByRecipientIdOrderByCreatedAtDesc(owner.getId());

        assertThat(tenantANotifs).anyMatch(n -> n.getRentCharge() != null && n.getRentCharge().getId().equals(chargeA.id()));
        assertThat(tenantBNotifs).noneMatch(n -> n.getRentCharge() != null && n.getRentCharge().getId().equals(chargeB.id()));
        assertThat(ownerNotifs).noneMatch(n -> n.getRentCharge() != null && n.getRentCharge().getId().equals(chargeA.id()));
    }

    // 12 & 13. Tenant cannot access another tenant's payments; Owner cannot access another owner's records
    @Test
    void authorization_preventsCrossTenantAndCrossOwnerBillingAccess() throws Exception {
        User owner1 = saveUser(Role.OWNER, "owner1");
        User owner2 = saveUser(Role.OWNER, "owner2");
        User tenant1 = saveUser(Role.TENANT, "tenant1");
        User tenant2 = saveUser(Role.TENANT, "tenant2");

        Lease lease1 = createLeaseWithRentAndDueDay(
                owner1, tenant1, new BigDecimal("25000.00"),
                LocalDate.of(2026, 1, 1), LocalDate.of(2027, 12, 31), 27);

        auth(owner1);
        RentChargeResponse charge1 = billingService.createRentCharge(lease1.getId(), YearMonth.of(2026, 11));
        auth(tenant1);
        PaymentResponse payment1 = billingService.recordPayment(
                new PaymentRequest(charge1.id(), new BigDecimal("10000.00"), "UPI", "T1-PAY"));

        // Tenant 2 cannot read Tenant 1's payment or pay Tenant 1's charge
        auth(tenant2);
        assertThatThrownBy(() -> billingService.getPayment(payment1.id()))
                .isInstanceOf(BillingAccessDeniedException.class);
        assertThatThrownBy(() -> billingService.recordPayment(
                new PaymentRequest(charge1.id(), new BigDecimal("1000.00"), "UPI", "HACK")))
                .isInstanceOf(BillingAccessDeniedException.class);

        mockMvc.perform(get("/payments/" + payment1.id())
                        .header("Authorization", "Bearer " + jwtService.generateToken(tenant2)))
                .andExpect(status().isForbidden());

        // Owner 2 cannot read Owner 1's payment or see Owner 1's lease in overview
        auth(owner2);
        assertThatThrownBy(() -> billingService.getPayment(payment1.id()))
                .isInstanceOf(BillingAccessDeniedException.class);

        BillingOverviewResponse owner2Overview = billingService.getBillingOverview();
        assertThat(owner2Overview.leases()).noneMatch(l -> l.leaseId().equals(lease1.getId()));
        assertThat(owner2Overview.payments()).noneMatch(p -> p.id().equals(payment1.id()));
    }
}
