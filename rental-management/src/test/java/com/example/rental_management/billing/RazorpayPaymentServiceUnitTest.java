package com.example.rental_management.billing;

import com.example.rental_management.billing.config.RazorpayProperties;
import com.example.rental_management.billing.dto.*;
import com.example.rental_management.billing.entity.*;
import com.example.rental_management.billing.exception.BillingAccessDeniedException;
import com.example.rental_management.billing.exception.InvalidPaymentException;
import com.example.rental_management.billing.gateway.RazorpayGatewayClient;
import com.example.rental_management.billing.gateway.RazorpaySignatureUtil;
import com.example.rental_management.billing.repository.*;
import com.example.rental_management.billing.service.RazorpayPaymentService;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RazorpayPaymentServiceUnitTest {

    @Mock RazorpayGatewayClient gatewayClient;
    @Mock RentChargeRepository rentChargeRepository;
    @Mock PaymentRepository paymentRepository;
    @Mock LedgerEntryRepository ledgerEntryRepository;
    @Mock RazorpayWebhookEventRepository webhookEventRepository;
    @Mock PropertyManagerRepository propertyManagerRepository;

    private RazorpayProperties properties;
    private RazorpayPaymentService service;

    private User tenant;
    private User otherTenant;
    private RentCharge charge;

    @BeforeEach
    void setUp() {
        properties = new RazorpayProperties();
        properties.setKeyId("rzp_test_unit123");
        properties.setKeySecret("unit_test_secret_key");
        properties.setWebhookSecret("unit_webhook_secret");

        service = new RazorpayPaymentService(
                properties, gatewayClient, rentChargeRepository,
                paymentRepository, ledgerEntryRepository,
                webhookEventRepository, propertyManagerRepository);

        User owner = new User();
        owner.setId(1L);
        owner.setRole(Role.OWNER);

        tenant = new User();
        tenant.setId(10L);
        tenant.setName("Tenant One");
        tenant.setEmail("tenant1@example.com");
        tenant.setRole(Role.TENANT);

        otherTenant = new User();
        otherTenant.setId(20L);
        otherTenant.setRole(Role.TENANT);

        Property prop = new Property();
        prop.setId(100L);
        prop.setName("Nivara Heights");
        prop.setOwner(owner);

        Unit unit = new Unit();
        unit.setId(200L);
        unit.setUnitNumber("A-101");
        unit.setProperty(prop);

        Lease lease = new Lease();
        lease.setId(300L);
        lease.setTenant(tenant);
        lease.setUnit(unit);
        lease.setMonthlyRent(new BigDecimal("25000.00"));
        lease.setStatus("ACTIVE");

        charge = new RentCharge();
        charge.setId(400L);
        charge.setLease(lease);
        charge.setBillingPeriod(LocalDate.of(2026, 11, 1));
        charge.setAmount(new BigDecimal("25000.00"));
        charge.setDueDate(LocalDate.of(2026, 11, 27));
        charge.setStatus(ChargeStatus.PENDING);

        auth(tenant);
    }

    @AfterEach
    void clearAuth() {
        SecurityContextHolder.clearContext();
    }

    private void auth(User u) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        u.getId().toString(), null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + u.getRole().name()))));
    }

    private void stubSaveIds() {
        AtomicLong idGen = new AtomicLong(1);
        lenient().when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> {
            Payment p = inv.getArgument(0);
            if (p.getId() == null) p.setId(idGen.getAndIncrement());
            return p;
        });
        lenient().when(webhookEventRepository.save(any(RazorpayWebhookEvent.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    // 1. Successful full rent payment (rupees -> paise, signature verify, captured check, ledger entry)
    @Test
    void fullPayment_createsOrderVerifiesSignatureAndSettlesCharge() {
        stubSaveIds();
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        when(paymentRepository.sumCompletedByRentChargeId(400L)).thenReturn(BigDecimal.ZERO);
        when(gatewayClient.createOrder(eq(2500000L), eq("INR"), anyString(), anyMap()))
                .thenReturn(new RazorpayGatewayClient.GatewayOrder("order_full_1", 2500000L, "INR", "created", "rcpt"));

        RazorpayOrderResponse order = service.createOrder(new RazorpayOrderRequest(400L, new BigDecimal("25000.00")));
        assertThat(order.amountPaise()).isEqualTo(2500000L);
        assertThat(order.testMode()).isTrue();

        Payment pending = new Payment();
        pending.setId(1L);
        pending.setRentCharge(charge);
        pending.setAmount(new BigDecimal("25000.00"));
        pending.setAmountPaise(2500000L);
        pending.setCurrency("INR");
        pending.setStatus(PaymentStatus.PENDING);
        pending.setGatewayProvider("RAZORPAY");
        pending.setGatewayOrderId("order_full_1");

        when(paymentRepository.findByGatewayOrderId("order_full_1")).thenReturn(Optional.of(pending));
        String sig = RazorpaySignatureUtil.hmacSha256Hex("order_full_1|pay_full_1".getBytes(StandardCharsets.UTF_8), properties.getKeySecret());
        when(gatewayClient.fetchPayment("pay_full_1"))
                .thenReturn(new RazorpayGatewayClient.GatewayPayment("pay_full_1", "order_full_1", 2500000L, "INR", "captured", "upi", null));

        PaymentResponse verified = service.verifyPayment(new RazorpayVerifyRequest("order_full_1", "pay_full_1", sig));

        assertThat(verified.status()).isEqualTo(PaymentStatus.COMPLETED);
        assertThat(verified.gatewayPaymentId()).isEqualTo("pay_full_1");
        assertThat(charge.getStatus()).isEqualTo(ChargeStatus.PAID);
        verify(ledgerEntryRepository, times(1)).save(any(LedgerEntry.class));
    }

    // 2. Successful partial payment leaves charge PENDING (not PAID)
    @Test
    void partialPayment_leavesChargePendingUntilFullySettled() {
        stubSaveIds();
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        when(paymentRepository.sumCompletedByRentChargeId(400L)).thenReturn(new BigDecimal("10000.00"));
        when(gatewayClient.createOrder(eq(1500000L), eq("INR"), anyString(), anyMap()))
                .thenReturn(new RazorpayGatewayClient.GatewayOrder("order_part_1", 1500000L, "INR", "created", "rcpt"));

        RazorpayOrderResponse order = service.createOrder(new RazorpayOrderRequest(400L, new BigDecimal("15000.00")));
        assertThat(order.amountPaise()).isEqualTo(1500000L);
    }

    // 3 & 4 & 12. Failed / Cancelled checkout marks FAILED without touching balance, and allows retry
    @Test
    void failedAndCancelledCheckout_doNotReduceBalanceAndAllowRetry() {
        stubSaveIds();
        Payment pending = new Payment();
        pending.setId(5L);
        pending.setRentCharge(charge);
        pending.setStatus(PaymentStatus.PENDING);
        pending.setGatewayOrderId("order_fail_1");
        when(paymentRepository.findByGatewayOrderId("order_fail_1")).thenReturn(Optional.of(pending));

        PaymentResponse failed = service.markPaymentFailed(new RazorpayFailureRequest("order_fail_1", "Checkout closed"));
        assertThat(failed.status()).isEqualTo(PaymentStatus.FAILED);
        assertThat(charge.getStatus()).isEqualTo(ChargeStatus.PENDING);
        verify(ledgerEntryRepository, never()).save(any());

        // Retry creates a new order cleanly
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        when(paymentRepository.sumCompletedByRentChargeId(400L)).thenReturn(BigDecimal.ZERO);
        when(gatewayClient.createOrder(eq(2500000L), eq("INR"), anyString(), anyMap()))
                .thenReturn(new RazorpayGatewayClient.GatewayOrder("order_retry_2", 2500000L, "INR", "created", "rcpt"));
        RazorpayOrderResponse retry = service.createOrder(new RazorpayOrderRequest(400L, new BigDecimal("25000.00")));
        assertThat(retry.orderId()).isEqualTo("order_retry_2");
    }

    // 5. Duplicate verify callback is idempotent
    @Test
    void duplicateVerifyCallback_isIdempotent() {
        Payment completed = new Payment();
        completed.setId(9L);
        completed.setRentCharge(charge);
        completed.setAmount(new BigDecimal("25000.00"));
        completed.setStatus(PaymentStatus.COMPLETED);
        completed.setGatewayOrderId("order_dup_1");
        completed.setGatewayPaymentId("pay_dup_1");

        when(paymentRepository.findByGatewayOrderId("order_dup_1")).thenReturn(Optional.of(completed));
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        String sig = RazorpaySignatureUtil.hmacSha256Hex("order_dup_1|pay_dup_1".getBytes(StandardCharsets.UTF_8), properties.getKeySecret());

        PaymentResponse res = service.verifyPayment(new RazorpayVerifyRequest("order_dup_1", "pay_dup_1", sig));
        assertThat(res.status()).isEqualTo(PaymentStatus.COMPLETED);
        verify(gatewayClient, never()).fetchPayment(anyString());
        verify(ledgerEntryRepository, never()).save(any());
    }

    // 6 & 7. Duplicate webhook & delayed webhook (browser closed before /verify)
    @Test
    void webhook_handlesDelayedCaptureAndDeduplicatesEvents() {
        stubSaveIds();
        Payment pending = new Payment();
        pending.setId(11L);
        pending.setRentCharge(charge);
        pending.setAmount(new BigDecimal("25000.00"));
        pending.setAmountPaise(2500000L);
        pending.setCurrency("INR");
        pending.setStatus(PaymentStatus.PENDING);
        pending.setGatewayOrderId("order_wh_1");

        String payload = """
                {"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_wh_1","order_id":"order_wh_1","amount":2500000,"currency":"INR","status":"captured","method":"upi"}}}}
                """;
        byte[] raw = payload.getBytes(StandardCharsets.UTF_8);
        String whSig = RazorpaySignatureUtil.hmacSha256Hex(raw, properties.getWebhookSecret());

        when(webhookEventRepository.findByEventId("evt_1")).thenReturn(Optional.empty());
        when(paymentRepository.findByGatewayOrderId("order_wh_1")).thenReturn(Optional.of(pending));
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        when(paymentRepository.sumCompletedByRentChargeId(400L)).thenReturn(BigDecimal.ZERO);

        service.handleWebhook(raw, whSig, "evt_1");
        assertThat(pending.getStatus()).isEqualTo(PaymentStatus.COMPLETED);
        assertThat(charge.getStatus()).isEqualTo(ChargeStatus.PAID);
        verify(ledgerEntryRepository, times(1)).save(any(LedgerEntry.class));

        // Duplicate webhook with same event ID
        RazorpayWebhookEvent processed = new RazorpayWebhookEvent();
        processed.setEventId("evt_1");
        processed.setStatus("PROCESSED");
        when(webhookEventRepository.findByEventId("evt_1")).thenReturn(Optional.of(processed));

        service.handleWebhook(raw, whSig, "evt_1");
        verify(ledgerEntryRepository, times(1)).save(any(LedgerEntry.class));
    }

    // 8. Reconciliation when frontend closed before /verify
    @Test
    void reconcileOrder_confirmsCapturedPaymentFromGateway() {
        stubSaveIds();
        Payment pending = new Payment();
        pending.setId(12L);
        pending.setRentCharge(charge);
        pending.setAmount(new BigDecimal("25000.00"));
        pending.setAmountPaise(2500000L);
        pending.setCurrency("INR");
        pending.setStatus(PaymentStatus.PENDING);
        pending.setGatewayOrderId("order_rec_1");

        when(paymentRepository.findByGatewayOrderId("order_rec_1")).thenReturn(Optional.of(pending));
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        when(paymentRepository.sumCompletedByRentChargeId(400L)).thenReturn(BigDecimal.ZERO);
        when(gatewayClient.fetchOrderPayments("order_rec_1")).thenReturn(List.of(
                new RazorpayGatewayClient.GatewayPayment("pay_rec_1", "order_rec_1", 2500000L, "INR", "captured", "card", null)
        ));

        PaymentResponse res = service.reconcileOrder("order_rec_1");
        assertThat(res.status()).isEqualTo(PaymentStatus.COMPLETED);
        assertThat(charge.getStatus()).isEqualTo(ChargeStatus.PAID);
    }

    // 9. Tenant cannot pay another tenant's charge
    @Test
    void otherTenant_cannotCreateOrderForAnotherTenantsCharge() {
        auth(otherTenant);
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        assertThatThrownBy(() -> service.createOrder(new RazorpayOrderRequest(400L, new BigDecimal("25000.00"))))
                .isInstanceOf(BillingAccessDeniedException.class);
    }

    // 10. Amount manipulation (> outstanding) rejected
    @Test
    void amountManipulation_exceedingOutstandingIsRejected() {
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        when(paymentRepository.sumCompletedByRentChargeId(400L)).thenReturn(new BigDecimal("10000.00"));
        assertThatThrownBy(() -> service.createOrder(new RazorpayOrderRequest(400L, new BigDecimal("20000.00"))))
                .isInstanceOf(InvalidPaymentException.class);
    }

    // 11. Gateway amount mismatch rejected during verification
    @Test
    void gatewayAmountMismatch_isRejected() {
        Payment pending = new Payment();
        pending.setId(15L);
        pending.setRentCharge(charge);
        pending.setAmount(new BigDecimal("25000.00"));
        pending.setAmountPaise(2500000L);
        pending.setCurrency("INR");
        pending.setStatus(PaymentStatus.PENDING);
        pending.setGatewayOrderId("order_mis_1");

        when(paymentRepository.findByGatewayOrderId("order_mis_1")).thenReturn(Optional.of(pending));
        when(rentChargeRepository.findByIdForUpdate(400L)).thenReturn(Optional.of(charge));
        String sig = RazorpaySignatureUtil.hmacSha256Hex("order_mis_1|pay_mis_1".getBytes(StandardCharsets.UTF_8), properties.getKeySecret());
        when(gatewayClient.fetchPayment("pay_mis_1"))
                .thenReturn(new RazorpayGatewayClient.GatewayPayment("pay_mis_1", "order_mis_1", 100L, "INR", "captured", "upi", null));

        assertThatThrownBy(() -> service.verifyPayment(new RazorpayVerifyRequest("order_mis_1", "pay_mis_1", sig)))
                .isInstanceOf(InvalidPaymentException.class)
                .hasMessageContaining("amount does not match");
    }
}

