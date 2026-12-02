package com.example.rental_management.auth.service;

import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class EmailServiceImpl implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailServiceImpl.class);

    private final JavaMailSender mailSender;
    private final Map<String, String> devPreviewUrls = new ConcurrentHashMap<>();

    @Value("${app.mail.enabled:false}")
    private boolean mailEnabled;

    @Value("${app.auth.dev-token-preview:false}")
    private boolean devTokenPreview;

    @Value("${app.mail.from:noreply@nivara.internal}")
    private String fromEmail;

    @Value("${app.frontend.url:http://localhost:5173}")
    private String frontendUrl;

    @Autowired
    public EmailServiceImpl(@Autowired(required = false) JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    @Override
    public void sendVerificationEmail(String recipientEmail, String recipientName, String rawToken) {
        String base = cleanUrl(frontendUrl);
        String verifyUrl = base + "/verify-email?token=" + rawToken;
        String subject = "Verify your email address — Nivara";

        String html = buildEmailTemplate(
                "Verify your email",
                "Hello " + recipientName + ",",
                "Thank you for signing up with Nivara. Please confirm your email address by clicking the button below to activate all features of your account.",
                "Verify Email Address",
                verifyUrl,
                "This verification link will expire in 24 hours. If you did not create a Nivara account, you can safely ignore this email."
        );

        String text = "Hello " + recipientName + ",\n\n"
                + "Please verify your email address by visiting:\n"
                + verifyUrl + "\n\n"
                + "This link will expire in 24 hours. If you did not register, please ignore this email.";

        sendEmail(recipientEmail, subject, html, text, verifyUrl);
    }

    @Override
    public void sendPasswordResetEmail(String recipientEmail, String recipientName, String rawToken) {
        String base = cleanUrl(frontendUrl);
        String resetUrl = base + "/reset-password?token=" + rawToken;
        String subject = "Reset your Nivara password";

        String html = buildEmailTemplate(
                "Reset your password",
                "Hello " + recipientName + ",",
                "We received a request to reset the password for your Nivara account. Click the button below to choose a new password.",
                "Reset Password",
                resetUrl,
                "This password reset link will expire in 30 minutes. If you did not request a password reset, no further action is required and your account remains secure."
        );

        String text = "Hello " + recipientName + ",\n\n"
                + "We received a request to reset your password. Reset it here:\n"
                + resetUrl + "\n\n"
                + "This link will expire in 30 minutes. If you did not request this, please ignore this email.";

        sendEmail(recipientEmail, subject, html, text, resetUrl);
    }

    @Override
    public void sendPasswordChangedEmail(String recipientEmail, String recipientName) {
        String subject = "Your Nivara password was changed";

        String html = buildEmailTemplate(
                "Password updated",
                "Hello " + recipientName + ",",
                "The password for your Nivara account was successfully updated. You can now use your new password to sign in.",
                null,
                null,
                "If you did not perform this change, please contact our support team immediately or reset your password to protect your account."
        );

        String text = "Hello " + recipientName + ",\n\n"
                + "The password for your Nivara account has been changed.\n"
                + "If you did not perform this change, please secure your account immediately.";

        sendEmail(recipientEmail, subject, html, text, null);
    }

    @Override
    public void sendGoogleAccountNoticeEmail(String recipientEmail, String recipientName) {
        String loginUrl = cleanUrl(frontendUrl) + "/login";
        String subject = "Sign in to Nivara with Google";

        String html = buildEmailTemplate(
                "Google Sign-In Account",
                "Hello " + recipientName + ",",
                "A password reset was requested for this email address. However, your Nivara account is linked to Google Sign-In and does not require a password.",
                "Sign In with Google",
                loginUrl,
                "To access your account, simply visit the sign-in page and select 'Continue with Google'."
        );

        String text = "Hello " + recipientName + ",\n\n"
                + "Your Nivara account uses Google Sign-In. You do not have a separate password.\n"
                + "Please sign in using Google at: " + loginUrl;

        sendEmail(recipientEmail, subject, html, text, loginUrl);
    }

    @Override
    public Optional<String> getDevPreviewUrl(String recipientEmail) {
        if (mailEnabled || !devTokenPreview || recipientEmail == null || recipientEmail.isBlank()) {
            return Optional.empty();
        }
        return Optional.ofNullable(devPreviewUrls.get(recipientEmail.trim().toLowerCase(Locale.ROOT)));
    }

    private void sendEmail(String recipientEmail, String subject, String htmlContent, String plainText, String actionUrl) {
        log.info("[EMAIL NOTIFICATION] To: {} | Subject: {}", recipientEmail, subject);

        if (!mailEnabled || mailSender == null) {
            if (devTokenPreview && actionUrl != null && recipientEmail != null) {
                devPreviewUrls.put(recipientEmail.trim().toLowerCase(Locale.ROOT), actionUrl);
            }
            log.info("[EMAIL DELIVERY SKIPPED] Mail delivery is disabled or mail sender is unconfigured for recipient: {}", recipientEmail);
            return;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(fromEmail);
            helper.setTo(recipientEmail);
            helper.setSubject(subject);
            helper.setText(plainText, htmlContent);

            mailSender.send(message);
            log.info("[EMAIL DELIVERED] Successfully sent email to {}", recipientEmail);
        } catch (Exception ex) {
            log.warn("[EMAIL DELIVERY FAILED] Could not send email to {}: {}", recipientEmail, ex.getMessage());
        }
    }

    private String cleanUrl(String url) {
        if (url == null || url.isBlank()) return "http://localhost:5173";
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    private String buildEmailTemplate(String headerTitle, String greeting, String bodyText, String buttonText, String buttonUrl, String note) {
        StringBuilder sb = new StringBuilder();
        sb.append("<!DOCTYPE html><html><head><meta charset=\"UTF-8\">");
        sb.append("<style>");
        sb.append("body { margin: 0; padding: 0; background-color: #FAF9F5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #172F3B; }");
        sb.append(".container { max-width: 580px; margin: 30px auto; background-color: #ffffff; border: 1px solid #E5E7EB; border-radius: 8px; overflow: hidden; }");
        sb.append(".header { background-color: #172F3B; padding: 24px 32px; }");
        sb.append(".logo { font-size: 24px; font-weight: 700; color: #ffffff; letter-spacing: -0.5px; }");
        sb.append(".logo span { color: #8BA888; }");
        sb.append(".content { padding: 32px; }");
        sb.append(".title { font-size: 20px; font-weight: 600; color: #172F3B; margin-top: 0; margin-bottom: 16px; }");
        sb.append(".text { font-size: 15px; line-height: 1.6; color: #4B5563; margin-bottom: 24px; }");
        sb.append(".btn { display: inline-block; background-color: #172F3B; color: #ffffff !important; padding: 12px 28px; text-decoration: none; font-size: 14px; font-weight: 600; border-radius: 6px; }");
        sb.append(".btn:hover { background-color: #244654; }");
        sb.append(".note { font-size: 13px; color: #9CA3AF; line-height: 1.5; margin-top: 32px; border-top: 1px solid #F3F4F6; pt: 20px; padding-top: 16px; }");
        sb.append(".footer { padding: 20px 32px; background-color: #FAF9F5; font-size: 12px; color: #9CA3AF; text-align: center; }");
        sb.append("</style></head><body>");
        sb.append("<div class=\"container\">");
        sb.append("<div class=\"header\"><div class=\"logo\">nivara<span>.</span></div></div>");
        sb.append("<div class=\"content\">");
        sb.append("<h2 class=\"title\">").append(headerTitle).append("</h2>");
        sb.append("<p class=\"text\"><strong>").append(greeting).append("</strong><br>").append(bodyText).append("</p>");
        if (buttonText != null && buttonUrl != null) {
            sb.append("<div style=\"margin: 28px 0;\"><a href=\"").append(buttonUrl).append("\" class=\"btn\">").append(buttonText).append("</a></div>");
            sb.append("<p style=\"font-size: 12px; color: #6B7280; word-break: break-all;\">If the button doesn't work, copy and paste this link into your browser:<br><a href=\"").append(buttonUrl).append("\" style=\"color: #526b4d;\">").append(buttonUrl).append("</a></p>");
        }
        if (note != null) {
            sb.append("<div class=\"note\">").append(note).append("</div>");
        }
        sb.append("</div>");
        sb.append("<div class=\"footer\">&copy; ").append(java.time.Year.now().getValue()).append(" Nivara Living Inc. All rights reserved.</div>");
        sb.append("</div></body></html>");
        return sb.toString();
    }
}
