package com.example.rental_management.billing.gateway;

import java.util.List;
import java.util.Map;

/**
 * Abstraction over Razorpay REST APIs (Orders, Payments, Refunds)
 * so production uses HTTP calls and tests can stub deterministic gateway responses.
 */
public interface RazorpayGatewayClient {

    GatewayOrder createOrder(long amountPaise, String currency, String receipt, Map<String, String> notes);

    GatewayPayment fetchPayment(String paymentId);

    List<GatewayPayment> fetchOrderPayments(String orderId);

    GatewayRefund refundPayment(String paymentId, long amountPaise);

    record GatewayOrder(String id, long amountPaise, String currency, String status, String receipt) {}

    record GatewayPayment(
            String id,
            String orderId,
            long amountPaise,
            String currency,
            String status,
            String method,
            String errorDescription
    ) {}

    record GatewayRefund(String id, String paymentId, long amountPaise, String status) {}
}

