package com.example.rental_management.billing.controller;

import com.example.rental_management.billing.dto.*;
import com.example.rental_management.billing.service.RazorpayPaymentService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Razorpay Standard Checkout & Webhook endpoints.
 */
@RestController
public class RazorpayController {

    private final RazorpayPaymentService razorpayPaymentService;

    public RazorpayController(RazorpayPaymentService razorpayPaymentService) {
        this.razorpayPaymentService = razorpayPaymentService;
    }

    @GetMapping("/payments/razorpay/config")
    public ResponseEntity<RazorpayConfigResponse> getConfig() {
        return ResponseEntity.ok(razorpayPaymentService.getConfig());
    }

    @PostMapping("/payments/razorpay/orders")
    public ResponseEntity<RazorpayOrderResponse> createOrder(@RequestBody RazorpayOrderRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(razorpayPaymentService.createOrder(request));
    }

    @PostMapping("/payments/razorpay/verify")
    public ResponseEntity<PaymentResponse> verifyPayment(@RequestBody RazorpayVerifyRequest request) {
        return ResponseEntity.ok(razorpayPaymentService.verifyPayment(request));
    }

    @PostMapping("/payments/razorpay/failed")
    public ResponseEntity<PaymentResponse> markFailed(@RequestBody RazorpayFailureRequest request) {
        return ResponseEntity.ok(razorpayPaymentService.markPaymentFailed(request));
    }

    @PostMapping("/payments/razorpay/demo-complete")
    public ResponseEntity<PaymentResponse> completeDemo(@RequestBody Map<String, Object> body) {
        String orderId = String.valueOf(body.getOrDefault("razorpayOrderId", ""));
        String method = String.valueOf(body.getOrDefault("method", "UPI"));
        boolean succeed = Boolean.parseBoolean(String.valueOf(body.getOrDefault("succeed", "true")));
        return ResponseEntity.ok(razorpayPaymentService.completeDemoPayment(orderId, method, succeed));
    }

    @PostMapping("/payments/razorpay/reconcile/{orderId}")
    public ResponseEntity<PaymentResponse> reconcileOrder(@PathVariable String orderId) {
        return ResponseEntity.ok(razorpayPaymentService.reconcileOrder(orderId));
    }

    @GetMapping("/payments/razorpay/reconciliation")
    public ResponseEntity<List<PaymentHistoryItemResponse>> getPendingReconciliation() {
        return ResponseEntity.ok(razorpayPaymentService.getPendingReconciliation());
    }

    /**
     * Razorpay Webhook receiver.
     * Authenticated via X-Razorpay-Signature HMAC-SHA256 over the raw request body.
     */
    @PostMapping("/webhooks/razorpay")
    public ResponseEntity<Map<String, String>> handleWebhook(
            @RequestBody byte[] rawPayload,
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
            @RequestHeader(value = "X-Razorpay-Event-Id", required = false) String eventId) {
        razorpayPaymentService.handleWebhook(rawPayload, signature, eventId);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
