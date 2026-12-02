package com.example.rental_management.billing.gateway;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Constant-time HMAC-SHA256 verification for Razorpay Checkout & Webhook signatures.
 */
public final class RazorpaySignatureUtil {

    private RazorpaySignatureUtil() {}

    public static boolean verifyPaymentSignature(
            String orderId, String paymentId, String signature, String keySecret) {
        if (orderId == null || paymentId == null || signature == null || keySecret == null || keySecret.isBlank()) {
            return false;
        }
        String payload = orderId + "|" + paymentId;
        String expected = hmacSha256Hex(payload.getBytes(StandardCharsets.UTF_8), keySecret);
        return constantTimeEquals(expected, signature);
    }

    public static boolean verifyWebhookSignature(
            byte[] rawPayload, String signature, String webhookSecret) {
        if (rawPayload == null || signature == null || webhookSecret == null || webhookSecret.isBlank()) {
            return false;
        }
        String expected = hmacSha256Hex(rawPayload, webhookSecret);
        return constantTimeEquals(expected, signature);
    }

    public static String hmacSha256Hex(byte[] data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] rawHmac = mac.doFinal(data);
            return toHex(rawHmac);
        } catch (Exception e) {
            throw new IllegalStateException("HMAC-SHA256 computation failed", e);
        }
    }

    public static String sha256Hex(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return toHex(md.digest(data));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 computation failed", e);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
                a.toLowerCase().getBytes(StandardCharsets.UTF_8),
                b.trim().toLowerCase().getBytes(StandardCharsets.UTF_8));
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }
}

