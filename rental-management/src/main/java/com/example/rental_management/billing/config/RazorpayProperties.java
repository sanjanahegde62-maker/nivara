package com.example.rental_management.billing.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Externalized Razorpay configuration bound from environment variables:
 * RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET.
 */
@Component
@ConfigurationProperties(prefix = "razorpay")
public class RazorpayProperties {

    private String keyId = "";
    private String keySecret = "";
    private String webhookSecret = "";
    private boolean demoMode = true;

    public String getKeyId() {
        return keyId;
    }

    public void setKeyId(String keyId) {
        this.keyId = keyId != null ? keyId.trim() : "";
    }

    public String getKeySecret() {
        return keySecret;
    }

    public void setKeySecret(String keySecret) {
        this.keySecret = keySecret != null ? keySecret.trim() : "";
    }

    public String getWebhookSecret() {
        return webhookSecret;
    }

    public void setWebhookSecret(String webhookSecret) {
        this.webhookSecret = webhookSecret != null ? webhookSecret.trim() : "";
    }

    public boolean isDemoMode() {
        return demoMode && !isConfigured();
    }

    public void setDemoMode(boolean demoMode) {
        this.demoMode = demoMode;
    }

    public boolean isConfigured() {
        return !keyId.isBlank() && !keySecret.isBlank();
    }

    public String getEffectiveKeyId() {
        return isConfigured() ? keyId : (demoMode ? "rzp_test_demo_nivara" : "");
    }

    public String getEffectiveKeySecret() {
        return isConfigured() ? keySecret : (demoMode ? "demo_local_verification_key" : "");
    }

    public boolean isGatewayAvailable() {
        return isConfigured() || demoMode;
    }

    public boolean isWebhookConfigured() {
        return !webhookSecret.isBlank();
    }

    public boolean isTestMode() {
        return keyId.startsWith("rzp_test_");
    }
}
