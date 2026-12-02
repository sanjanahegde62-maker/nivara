package com.example.rental_management.billing.gateway;

import com.example.rental_management.billing.config.RazorpayProperties;
import com.example.rental_management.billing.exception.InvalidBillingRequestException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Production HTTP client for Razorpay Orders, Payments, and Refunds APIs.
 * Never logs keySecret or authorization headers.
 */
@Component
public class HttpRazorpayGatewayClient implements RazorpayGatewayClient {

    private static final String BASE_URL = "https://api.razorpay.com/v1";

    private final RazorpayProperties properties;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public HttpRazorpayGatewayClient(RazorpayProperties properties) {
        this.properties = properties;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    @Override
    public GatewayOrder createOrder(long amountPaise, String currency, String receipt, Map<String, String> notes) {
        if (properties.isDemoMode()) {
            String demoOrderId = "order_demo_" + System.currentTimeMillis();
            return new GatewayOrder(demoOrderId, amountPaise, currency, "created", receipt);
        }
        ensureConfigured();
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("amount", amountPaise);
            body.put("currency", currency);
            body.put("receipt", receipt);
            if (notes != null && !notes.isEmpty()) {
                body.put("notes", notes);
            }

            JsonNode root = post("/orders", objectMapper.writeValueAsString(body));
            return new GatewayOrder(
                    root.path("id").asText(),
                    root.path("amount").asLong(),
                    root.path("currency").asText("INR"),
                    root.path("status").asText(),
                    root.path("receipt").asText()
            );
        } catch (InvalidBillingRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new InvalidBillingRequestException("Unable to create Razorpay order: " + ex.getMessage());
        }
    }

    @Override
    public GatewayPayment fetchPayment(String paymentId) {
        ensureConfigured();
        try {
            JsonNode root = get("/payments/" + paymentId);
            return toGatewayPayment(root);
        } catch (InvalidBillingRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new InvalidBillingRequestException("Unable to verify payment with Razorpay");
        }
    }

    @Override
    public List<GatewayPayment> fetchOrderPayments(String orderId) {
        ensureConfigured();
        try {
            JsonNode root = get("/orders/" + orderId + "/payments");
            List<GatewayPayment> items = new ArrayList<>();
            JsonNode arr = root.path("items");
            if (arr.isArray()) {
                for (JsonNode item : arr) {
                    items.add(toGatewayPayment(item));
                }
            }
            return items;
        } catch (InvalidBillingRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new InvalidBillingRequestException("Unable to fetch order payments from Razorpay");
        }
    }

    @Override
    public GatewayRefund refundPayment(String paymentId, long amountPaise) {
        if (properties.isDemoMode()) {
            return new GatewayRefund("rfnd_demo_" + System.currentTimeMillis(), paymentId, amountPaise, "processed");
        }
        ensureConfigured();
        try {
            String json = objectMapper.writeValueAsString(Map.of("amount", amountPaise));
            JsonNode root = post("/payments/" + paymentId + "/refund", json);
            return new GatewayRefund(
                    root.path("id").asText(),
                    root.path("payment_id").asText(paymentId),
                    root.path("amount").asLong(amountPaise),
                    root.path("status").asText()
            );
        } catch (InvalidBillingRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new InvalidBillingRequestException("Unable to process Razorpay refund");
        }
    }

    private GatewayPayment toGatewayPayment(JsonNode node) {
        return new GatewayPayment(
                node.path("id").asText(),
                node.path("order_id").asText(),
                node.path("amount").asLong(),
                node.path("currency").asText("INR"),
                node.path("status").asText(),
                node.path("method").asText("RAZORPAY").toUpperCase(),
                node.path("error_description").isNull() ? null : node.path("error_description").asText(null)
        );
    }

    private JsonNode post(String path, String jsonBody) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(BASE_URL + path))
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", basicAuthHeader())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new InvalidBillingRequestException("Razorpay API returned HTTP " + resp.statusCode());
        }
        return objectMapper.readTree(resp.body());
    }

    private JsonNode get(String path) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(BASE_URL + path))
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", basicAuthHeader())
                .GET()
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new InvalidBillingRequestException("Razorpay API returned HTTP " + resp.statusCode());
        }
        return objectMapper.readTree(resp.body());
    }

    private String basicAuthHeader() {
        String creds = properties.getKeyId() + ":" + properties.getKeySecret();
        return "Basic " + Base64.getEncoder().encodeToString(creds.getBytes(StandardCharsets.UTF_8));
    }

    private void ensureConfigured() {
        if (!properties.isConfigured()) {
            throw new InvalidBillingRequestException(
                    "Razorpay payment gateway is not configured (set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET)");
        }
    }
}
