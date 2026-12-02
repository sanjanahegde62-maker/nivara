package com.example.rental_management.auth.service;

import java.util.Optional;

public interface EmailService {
    void sendVerificationEmail(String recipientEmail, String recipientName, String rawToken);
    void sendPasswordResetEmail(String recipientEmail, String recipientName, String rawToken);
    void sendPasswordChangedEmail(String recipientEmail, String recipientName);
    void sendGoogleAccountNoticeEmail(String recipientEmail, String recipientName);

    default Optional<String> getDevPreviewUrl(String recipientEmail) {
        return Optional.empty();
    }
}
