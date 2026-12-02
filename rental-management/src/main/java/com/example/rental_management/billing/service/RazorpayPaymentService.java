package com.example.rental_management.billing.service;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.billing.config.RazorpayProperties;
import com.example.rental_management.billing.dto.*;
import com.example.rental_management.billing.entity.*;
import com.example.rental_management.billing.exception.*;
import com.example.rental_management.billing.gateway.RazorpayGatewayClient;
import com.example.rental_management.billing.gateway.RazorpaySignatureUtil;
import com.example.rental_management.billing.repository.*;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.user.entity.Role;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Handles Razorpay Standard Checkout orders, signature & API verification,
 * idempotent webhook processing, and payment reconciliation within Nivara's
 * existing RentCharge / Payment / LedgerEntry model.
 */
@Service
public class RazorpayPaymentService {

    private static final Logger log = LoggerFactory.getLogger(RazorpayPaymentService.class);
    private static final String PROVIDER_RAZORPAY = "RAZORPAY";
    private static final String CURRENCY_INR = "INR";

    private final RazorpayProperties properties;
    private final RazorpayGatewayClient gatewayClient;
    private final RentChargeRepository rentChargeRepository;
    private final PaymentRepository paymentRepository;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final RazorpayWebhookEventRepository webhookEventRepository;
    private final PropertyManagerRepository propertyManagerRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public RazorpayPaymentService(
            RazorpayProperties properties,
            RazorpayGatewayClient gatewayClient,
            RentChargeRepository rentChargeRepository,
            PaymentRepository paymentRepository,
            LedgerEntryRepository ledgerEntryRepository,
            RazorpayWebhookEventRepository webhookEventRepository,
            PropertyManagerRepository propertyManagerRepository) {
        this.properties = properties;
        this.gatewayClient = gatewayClient;
        this.rentChargeRepository = rentChargeRepository;
        this.paymentRepository = paymentRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.webhookEventRepository = webhookEventRepository;
        this.propertyManagerRepository = propertyManagerRepository;
    }

    public RazorpayConfigResponse getConfig() {
        boolean configured = properties.isGatewayAvailable();
        return new RazorpayConfigResponse(
                configured,
                properties.isTestMode() || properties.isDemoMode(),
                properties.isDemoMode(),
                configured ? properties.getEffectiveKeyId() : null
        );
    }

    @Transactional
    public RazorpayOrderResponse createOrder(RazorpayOrderRequest request) {
        if (!properties.isGatewayAvailable()) {
            throw new InvalidBillingRequestException(
                    "Razorpay payment gateway is not configured on the server");
        }
        if (request == null || request.rentChargeId() == null) {
            throw new InvalidBillingRequestException("rentChargeId is required");
        }

        RentCharge charge = rentChargeRepository.findByIdForUpdate(request.rentChargeId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "rent charge not found: " + request.rentChargeId()));

        Lease lease = charge.getLease();
        authorizeTenant(lease);

        if (charge.getStatus() == ChargeStatus.PAID) {
            throw new InvalidPaymentException("rent charge is already fully paid");
        }

        BigDecimal alreadyPaid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
        if (alreadyPaid == null) alreadyPaid = BigDecimal.ZERO;
        BigDecimal outstanding = charge.getAmount().subtract(alreadyPaid);
        if (outstanding.compareTo(BigDecimal.ZERO) <= 0) {
            throw new InvalidPaymentException("rent charge has no outstanding balance");
        }

        BigDecimal requestedAmount = request.amount() != null ? request.amount() : outstanding;
        if (requestedAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new InvalidPaymentException("payment amount must be greater than zero");
        }
        if (requestedAmount.compareTo(outstanding) > 0) {
            throw new InvalidPaymentException(
                    "payment amount " + requestedAmount + " exceeds outstanding balance of " + outstanding);
        }

        long amountPaise;
        try {
            amountPaise = requestedAmount.multiply(BigDecimal.valueOf(100)).longValueExact();
        } catch (ArithmeticException ex) {
            throw new InvalidPaymentException("payment amount cannot have more than 2 decimal places");
        }

        String receipt = "nivara_rc_" + charge.getId() + "_" + System.currentTimeMillis();
        Map<String, String> notes = Map.of(
                "leaseId", String.valueOf(lease.getId()),
                "rentChargeId", String.valueOf(charge.getId()),
                "billingPeriod", charge.getBillingYearMonth().toString()
        );

        RazorpayGatewayClient.GatewayOrder order = gatewayClient.createOrder(
                amountPaise, CURRENCY_INR, receipt, notes);

        Payment attempt = new Payment();
        attempt.setRentCharge(charge);
        attempt.setAmount(requestedAmount);
        attempt.setAmountPaise(amountPaise);
        attempt.setCurrency(CURRENCY_INR);
        attempt.setPaymentDate(LocalDate.now());
        attempt.setPaymentMethod(PROVIDER_RAZORPAY);
        attempt.setStatus(PaymentStatus.PENDING);
        attempt.setSimulated(false);
        attempt.setGatewayProvider(PROVIDER_RAZORPAY);
        attempt.setGatewayOrderId(order.id());
        attempt = paymentRepository.save(attempt);

        return new RazorpayOrderResponse(
                properties.getEffectiveKeyId(),
                order.id(),
                amountPaise,
                requestedAmount,
                CURRENCY_INR,
                properties.isTestMode() || properties.isDemoMode(),
                properties.isDemoMode(),
                attempt.getId(),
                charge.getId(),
                lease.getUnit().getProperty().getName(),
                lease.getUnit().getUnitNumber(),
                charge.getBillingYearMonth().toString(),
                lease.getTenant().getName(),
                lease.getTenant().getEmail(),
                lease.getTenant().getPhone()
        );
    }

    /**
     * Demo-mode only completion endpoint (disabled automatically when real Razorpay keys are set).
     */
    @Transactional
    public PaymentResponse completeDemoPayment(String orderId, String method, boolean succeed) {
        if (!properties.isDemoMode()) {
            throw new BillingAccessDeniedException("Demo checkout is disabled when live/test Razorpay keys are configured");
        }
        if (!succeed) {
            return markPaymentFailed(new RazorpayFailureRequest(orderId, "Simulated gateway failure in Demo Mode"));
        }
        Payment payment = paymentRepository.findByGatewayOrderId(orderId.trim())
                .orElseThrow(() -> new ResourceNotFoundException("payment order not found: " + orderId));
        RentCharge charge = rentChargeRepository.findByIdForUpdate(payment.getRentCharge().getId())
                .orElseThrow(() -> new ResourceNotFoundException("rent charge not found"));
        authorizeTenant(charge.getLease());

        if (payment.getStatus() == PaymentStatus.COMPLETED) {
            return PaymentResponse.from(payment);
        }

        String demoPayId = "pay_demo_" + System.currentTimeMillis();
        String sig = RazorpaySignatureUtil.hmacSha256Hex(
                (orderId.trim() + "|" + demoPayId).getBytes(StandardCharsets.UTF_8),
                properties.getEffectiveKeySecret());
        String chosenMethod = (method != null && !method.isBlank()) ? method.trim().toUpperCase() : "UPI";
        RazorpayGatewayClient.GatewayPayment gp = new RazorpayGatewayClient.GatewayPayment(
                demoPayId,
                orderId.trim(),
                payment.getAmountPaise() != null ? payment.getAmountPaise() : 0L,
                CURRENCY_INR,
                "captured",
                chosenMethod,
                null
        );
        validateFetchedPayment(payment, gp);
        return PaymentResponse.from(confirmGatewayPayment(payment, charge, gp, sig));
    }

    @Transactional
    public PaymentResponse verifyPayment(RazorpayVerifyRequest request) {
        if (!properties.isConfigured()) {
            throw new InvalidBillingRequestException(
                    "Razorpay payment gateway is not configured on the server");
        }
        if (request == null
                || request.razorpayOrderId() == null || request.razorpayOrderId().isBlank()
                || request.razorpayPaymentId() == null || request.razorpayPaymentId().isBlank()
                || request.razorpaySignature() == null || request.razorpaySignature().isBlank()) {
            throw new InvalidBillingRequestException(
                    "razorpayOrderId, razorpayPaymentId, and razorpaySignature are required");
        }

        Payment payment = paymentRepository.findByGatewayOrderId(request.razorpayOrderId().trim())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "payment order not found: " + request.razorpayOrderId()));

        RentCharge charge = rentChargeRepository.findByIdForUpdate(payment.getRentCharge().getId())
                .orElseThrow(() -> new ResourceNotFoundException("rent charge not found"));

        authorizeTenant(charge.getLease());

        boolean validSignature = RazorpaySignatureUtil.verifyPaymentSignature(
                request.razorpayOrderId().trim(),
                request.razorpayPaymentId().trim(),
                request.razorpaySignature().trim(),
                properties.getKeySecret());
        if (!validSignature) {
            throw new InvalidPaymentException("invalid Razorpay payment signature");
        }

        if (payment.getStatus() == PaymentStatus.COMPLETED) {
            if (request.razorpayPaymentId().trim().equals(payment.getGatewayPaymentId())) {
                return PaymentResponse.from(payment);
            }
            throw new InvalidPaymentException("order has already been settled with a different payment");
        }

        RazorpayGatewayClient.GatewayPayment fetched =
                gatewayClient.fetchPayment(request.razorpayPaymentId().trim());

        validateFetchedPayment(payment, fetched);
        return PaymentResponse.from(
                confirmGatewayPayment(payment, charge, fetched, request.razorpaySignature().trim()));
    }

    @Transactional
    public PaymentResponse markPaymentFailed(RazorpayFailureRequest request) {
        if (request == null || request.razorpayOrderId() == null || request.razorpayOrderId().isBlank()) {
            throw new InvalidBillingRequestException("razorpayOrderId is required");
        }
        Payment payment = paymentRepository.findByGatewayOrderId(request.razorpayOrderId().trim())
                .orElseThrow(() -> new ResourceNotFoundException("payment order not found"));

        authorizeTenant(payment.getRentCharge().getLease());

        if (payment.getStatus() == PaymentStatus.PENDING) {
            payment.setStatus(PaymentStatus.FAILED);
            String reason = request.reason() != null ? request.reason().trim() : "Payment cancelled or failed";
            payment.setFailureReason(reason.length() > 255 ? reason.substring(0, 255) : reason);
            payment = paymentRepository.save(payment);
        }
        return PaymentResponse.from(payment);
    }

    @Transactional
    public PaymentResponse reconcileOrder(String orderId) {
        if (!properties.isConfigured()) {
            throw new InvalidBillingRequestException(
                    "Razorpay payment gateway is not configured on the server");
        }
        Payment payment = paymentRepository.findByGatewayOrderId(orderId.trim())
                .orElseThrow(() -> new ResourceNotFoundException("payment order not found: " + orderId));

        RentCharge charge = rentChargeRepository.findByIdForUpdate(payment.getRentCharge().getId())
                .orElseThrow(() -> new ResourceNotFoundException("rent charge not found"));

        authorizeReadOrManage(charge.getLease());

        if (payment.getStatus() == PaymentStatus.COMPLETED) {
            return PaymentResponse.from(payment);
        }

        List<RazorpayGatewayClient.GatewayPayment> gatewayPayments =
                gatewayClient.fetchOrderPayments(orderId.trim());

        Optional<RazorpayGatewayClient.GatewayPayment> captured = gatewayPayments.stream()
                .filter(gp -> "captured".equalsIgnoreCase(gp.status()))
                .findFirst();

        if (captured.isPresent()) {
            validateFetchedPayment(payment, captured.get());
            return PaymentResponse.from(confirmGatewayPayment(payment, charge, captured.get(), null));
        }

        Optional<RazorpayGatewayClient.GatewayPayment> failed = gatewayPayments.stream()
                .filter(gp -> "failed".equalsIgnoreCase(gp.status()))
                .findFirst();
        if (failed.isPresent() && payment.getStatus() == PaymentStatus.PENDING) {
            payment.setStatus(PaymentStatus.FAILED);
            payment.setGatewayPaymentId(failed.get().id());
            payment.setFailureReason(failed.get().errorDescription());
            payment = paymentRepository.save(payment);
        }

        return PaymentResponse.from(payment);
    }

    @Transactional(readOnly = true)
    public List<PaymentHistoryItemResponse> getPendingReconciliation() {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        List<Payment> pending = switch (role) {
            case OWNER -> paymentRepository.findPendingRazorpayByOwner(userId);
            case MANAGER -> paymentRepository.findPendingRazorpayByManager(userId);
            default -> throw new BillingAccessDeniedException(
                    "only owners or managers can view gateway reconciliation");
        };
        return pending.stream().map(PaymentHistoryItemResponse::from).toList();
    }

    @Transactional
    public void handleWebhook(byte[] rawPayload, String signature, String eventIdHeader) {
        if (!properties.isWebhookConfigured()) {
            throw new InvalidBillingRequestException("Razorpay webhook secret is not configured");
        }
        if (!RazorpaySignatureUtil.verifyWebhookSignature(rawPayload, signature, properties.getWebhookSecret())) {
            throw new BillingAccessDeniedException("invalid Razorpay webhook signature");
        }

        String dedupKey = (eventIdHeader != null && !eventIdHeader.isBlank())
                ? eventIdHeader.trim()
                : RazorpaySignatureUtil.sha256Hex(rawPayload);

        Optional<RazorpayWebhookEvent> existingEvent = webhookEventRepository.findByEventId(dedupKey);
        if (existingEvent.isPresent() && "PROCESSED".equals(existingEvent.get().getStatus())) {
            return; // Idempotent: already processed
        }

        String payloadText = new String(rawPayload, StandardCharsets.UTF_8);
        JsonNode root;
        try {
            root = objectMapper.readTree(payloadText);
        } catch (Exception e) {
            throw new InvalidBillingRequestException("malformed webhook JSON payload");
        }

        String eventType = root.path("event").asText("unknown");
        JsonNode paymentNode = root.path("payload").path("payment").path("entity");
        JsonNode orderNode = root.path("payload").path("order").path("entity");
        String orderId = !paymentNode.isMissingNode()
                ? paymentNode.path("order_id").asText(null)
                : orderNode.path("id").asText(null);
        String gatewayPaymentId = paymentNode.path("id").asText(null);

        RazorpayWebhookEvent eventRecord = existingEvent.orElseGet(RazorpayWebhookEvent::new);
        eventRecord.setEventId(dedupKey);
        eventRecord.setEventType(eventType);
        eventRecord.setGatewayOrderId(orderId);
        eventRecord.setGatewayPaymentId(gatewayPaymentId);
        eventRecord.setPayload(payloadText);
        eventRecord.setStatus("RECEIVED");
        eventRecord.setReceivedAt(LocalDateTime.now());
        eventRecord = webhookEventRepository.save(eventRecord);

        try {
            if ("payment.captured".equals(eventType) || "order.paid".equals(eventType)) {
                processCapturedWebhook(paymentNode, orderId, gatewayPaymentId);
            } else if ("payment.failed".equals(eventType)) {
                processFailedWebhook(paymentNode, orderId, gatewayPaymentId);
            } else if ("refund.processed".equals(eventType)) {
                processRefundWebhook(root.path("payload").path("refund").path("entity"), gatewayPaymentId);
            }
            eventRecord.setStatus("PROCESSED");
            eventRecord.setProcessedAt(LocalDateTime.now());
            webhookEventRepository.save(eventRecord);
        } catch (Exception ex) {
            eventRecord.setStatus("FAILED");
            String msg = ex.getMessage() != null ? ex.getMessage() : "Webhook processing failed";
            eventRecord.setErrorMessage(msg.length() > 500 ? msg.substring(0, 500) : msg);
            webhookEventRepository.save(eventRecord);
            throw ex;
        }
    }

    private void processCapturedWebhook(JsonNode paymentNode, String orderId, String gatewayPaymentId) {
        if (orderId == null || orderId.isBlank()) {
            return;
        }
        Optional<Payment> paymentOpt = paymentRepository.findByGatewayOrderId(orderId);
        if (paymentOpt.isEmpty()) {
            log.warn("Webhook received for unknown Razorpay order {}", orderId);
            return;
        }
        Payment payment = paymentOpt.get();
        if (payment.getStatus() == PaymentStatus.COMPLETED) {
            return; // Already confirmed via /verify or earlier webhook
        }

        RentCharge charge = rentChargeRepository.findByIdForUpdate(payment.getRentCharge().getId())
                .orElseThrow(() -> new ResourceNotFoundException("rent charge not found"));

        RazorpayGatewayClient.GatewayPayment gp = new RazorpayGatewayClient.GatewayPayment(
                gatewayPaymentId,
                orderId,
                paymentNode.path("amount").asLong(payment.getAmountPaise() != null ? payment.getAmountPaise() : 0L),
                paymentNode.path("currency").asText(CURRENCY_INR),
                "captured",
                paymentNode.path("method").asText(PROVIDER_RAZORPAY).toUpperCase(),
                null
        );
        validateFetchedPayment(payment, gp);
        confirmGatewayPayment(payment, charge, gp, null);
    }

    private void processFailedWebhook(JsonNode paymentNode, String orderId, String gatewayPaymentId) {
        if (orderId == null || orderId.isBlank()) {
            return;
        }
        paymentRepository.findByGatewayOrderId(orderId).ifPresent(payment -> {
            if (payment.getStatus() == PaymentStatus.PENDING) {
                payment.setStatus(PaymentStatus.FAILED);
                payment.setGatewayPaymentId(gatewayPaymentId);
                String desc = paymentNode.path("error_description").asText("Payment failed");
                payment.setFailureReason(desc.length() > 255 ? desc.substring(0, 255) : desc);
                paymentRepository.save(payment);
            }
        });
    }

    private void processRefundWebhook(JsonNode refundNode, String gatewayPaymentId) {
        String targetPaymentId = refundNode.path("payment_id").asText(gatewayPaymentId);
        if (targetPaymentId == null || targetPaymentId.isBlank()) {
            return;
        }
        paymentRepository.findByGatewayPaymentId(targetPaymentId).ifPresent(payment -> {
            if (payment.getStatus() != PaymentStatus.COMPLETED) {
                return;
            }
            RentCharge charge = rentChargeRepository.findByIdForUpdate(payment.getRentCharge().getId())
                    .orElseThrow(() -> new ResourceNotFoundException("rent charge not found"));
            payment.setStatus(PaymentStatus.REFUNDED);
            payment.setRefundId(refundNode.path("id").asText(null));
            paymentRepository.save(payment);

            BigDecimal remainingPaid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
            if (remainingPaid.compareTo(charge.getAmount()) < 0) {
                charge.setStatus(charge.getDueDate().isBefore(LocalDate.now())
                        ? ChargeStatus.OVERDUE : ChargeStatus.PENDING);
                rentChargeRepository.save(charge);
            }

            LedgerEntry entry = new LedgerEntry();
            entry.setLease(charge.getLease());
            entry.setEntryType(LedgerEntryType.REFUND);
            entry.setAmount(payment.getAmount());
            entry.setDescription("Razorpay refund processed for payment #" + payment.getId());
            entry.setRentChargeId(charge.getId());
            entry.setPaymentId(payment.getId());
            ledgerEntryRepository.save(entry);
        });
    }

    private void validateFetchedPayment(Payment payment, RazorpayGatewayClient.GatewayPayment fetched) {
        if (!payment.getGatewayOrderId().equals(fetched.orderId())) {
            throw new InvalidPaymentException("gateway payment order_id does not match");
        }
        if (!CURRENCY_INR.equalsIgnoreCase(fetched.currency())) {
            throw new InvalidPaymentException("unexpected payment currency: " + fetched.currency());
        }
        if (payment.getAmountPaise() != null && fetched.amountPaise() != payment.getAmountPaise()) {
            throw new InvalidPaymentException("gateway payment amount does not match order amount");
        }
        if (!"captured".equalsIgnoreCase(fetched.status())) {
            throw new InvalidPaymentException("payment is not captured (status=" + fetched.status() + ")");
        }
    }

    private Payment confirmGatewayPayment(
            Payment payment,
            RentCharge charge,
            RazorpayGatewayClient.GatewayPayment fetched,
            String signature) {

        if (payment.getStatus() == PaymentStatus.COMPLETED) {
            return payment;
        }

        BigDecimal alreadyPaid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
        if (alreadyPaid == null) alreadyPaid = BigDecimal.ZERO;
        BigDecimal outstanding = charge.getAmount().subtract(alreadyPaid);
        if (payment.getAmount().compareTo(outstanding) > 0) {
            throw new InvalidPaymentException(
                    "captured payment exceeds remaining outstanding balance of " + outstanding);
        }

        payment.setStatus(PaymentStatus.COMPLETED);
        payment.setGatewayPaymentId(fetched.id());
        if (signature != null) {
            payment.setGatewaySignature(signature);
        }
        if (fetched.method() != null && !fetched.method().isBlank()) {
            payment.setPaymentMethod(fetched.method().toUpperCase());
        }
        payment.setReference(fetched.id());
        payment.setPaymentDate(LocalDate.now());
        payment = paymentRepository.save(payment);

        BigDecimal newTotalPaid = alreadyPaid.add(payment.getAmount());
        if (newTotalPaid.compareTo(charge.getAmount()) == 0) {
            charge.setStatus(ChargeStatus.PAID);
            rentChargeRepository.save(charge);
        }

        LedgerEntry entry = new LedgerEntry();
        entry.setLease(charge.getLease());
        entry.setEntryType(LedgerEntryType.PAYMENT);
        entry.setAmount(payment.getAmount());
        entry.setDescription("Razorpay " + payment.getPaymentMethod() + " payment (" + fetched.id() + ")");
        entry.setRentChargeId(charge.getId());
        entry.setPaymentId(payment.getId());
        ledgerEntryRepository.save(entry);

        return payment;
    }

    private void authorizeTenant(Lease lease) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        if (role != Role.TENANT || !userId.equals(lease.getTenant().getId())) {
            throw new BillingAccessDeniedException(
                    "only the tenant who owns this lease may pay this charge");
        }
    }

    private void authorizeReadOrManage(Lease lease) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        boolean allowed = switch (role) {
            case TENANT -> userId.equals(lease.getTenant().getId());
            case OWNER -> userId.equals(lease.getUnit().getProperty().getOwner().getId());
            case MANAGER -> propertyManagerRepository
                    .findByPropertyIdAndManagerId(lease.getUnit().getProperty().getId(), userId)
                    .isPresent();
            case ADMIN, MAINTENANCE_STAFF -> false;
        };
        if (!allowed) {
            throw new BillingAccessDeniedException("not authorised to reconcile this payment");
        }
    }
}
