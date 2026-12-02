package com.example.rental_management.auth.service;

import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.Locale;

@Service
public class GoogleAuthService {

    private static final Logger log = LoggerFactory.getLogger(GoogleAuthService.class);

    private final String googleClientId;
    private final GoogleIdTokenVerifier verifier;

    public GoogleAuthService(@Value("${google.client-id:}") String googleClientId) {
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
        if (!this.googleClientId.isBlank()) {
            this.verifier = new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                    .setAudience(Collections.singletonList(this.googleClientId))
                    .build();
            log.info("Google OAuth verifier initialized for client ID: {}...",
                    this.googleClientId.substring(0, Math.min(12, this.googleClientId.length())));
        } else {
            this.verifier = null;
            log.info("Google client ID not provided. Real token verification will require GOOGLE_CLIENT_ID to be set.");
        }
    }

    /**
     * Verifies a raw Google ID token string and extracts verified claims.
     */
    public GoogleUserInfo verifyToken(String idTokenString) {
        if (idTokenString == null || idTokenString.isBlank()) {
            throw new IllegalArgumentException("Google ID token is required");
        }

        if (verifier == null) {
            throw new IllegalStateException("Google OAuth is not configured on this server. Please set GOOGLE_CLIENT_ID.");
        }

        try {
            GoogleIdToken idToken = verifier.verify(idTokenString);
            if (idToken == null) {
                throw new IllegalArgumentException("Invalid Google credential token or token expired");
            }

            GoogleIdToken.Payload payload = idToken.getPayload();
            String googleId = payload.getSubject();
            String email = payload.getEmail();
            Boolean emailVerified = payload.getEmailVerified();
            String name = (String) payload.get("name");

            if (googleId == null || googleId.isBlank()) {
                throw new IllegalArgumentException("Missing subject in Google credential");
            }

            if (email == null || email.isBlank()) {
                throw new IllegalArgumentException("Missing email in Google credential");
            }

            if (!Boolean.TRUE.equals(emailVerified)) {
                throw new IllegalArgumentException("Google email address is not verified by Google");
            }

            return new GoogleUserInfo(
                    googleId,
                    email.toLowerCase(Locale.ROOT).trim(),
                    name != null && !name.isBlank() ? name.trim() : "Google User",
                    true
            );
        } catch (IllegalArgumentException | IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            log.error("Failed to verify Google token: {}", e.getMessage());
            throw new IllegalArgumentException("Invalid Google credential: " + e.getMessage(), e);
        }
    }
}
