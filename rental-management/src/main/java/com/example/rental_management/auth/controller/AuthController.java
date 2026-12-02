package com.example.rental_management.auth.controller;

import com.example.rental_management.auth.dto.AuthMessageResponse;
import com.example.rental_management.auth.dto.ChangePasswordRequest;
import com.example.rental_management.auth.dto.ForgotPasswordRequest;
import com.example.rental_management.auth.dto.GoogleAuthRequest;
import com.example.rental_management.auth.dto.LoginRequest;
import com.example.rental_management.auth.dto.LoginResponse;
import com.example.rental_management.auth.dto.RegisterRequest;
import com.example.rental_management.auth.dto.ResendVerificationRequest;
import com.example.rental_management.auth.dto.ResetPasswordRequest;
import com.example.rental_management.auth.dto.SwitchRoleRequest;
import com.example.rental_management.auth.dto.VerifyEmailRequest;
import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.auth.service.AuthService;
import com.example.rental_management.user.entity.User;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public LoginResponse register(@Valid @RequestBody RegisterRequest request) {
        User user = authService.register(
                request.name(),
                request.email(),
                request.password(),
                request.phone(),
                request.role());
        String token = authService.generateToken(user);
        return response(user, token);
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        User user = authService.login(request.email(), request.password());
        String token = authService.generateToken(user);
        return response(user, token);
    }

    @PostMapping("/google")
    public LoginResponse googleAuth(@Valid @RequestBody GoogleAuthRequest request) {
        User user = authService.googleLoginOrRegister(request.idToken(), request.role());
        String token = authService.generateToken(user);
        return response(user, token);
    }

    @PostMapping("/verify-email")
    public AuthMessageResponse verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        return authService.verifyEmail(request.token());
    }

    @GetMapping("/verify-email")
    public AuthMessageResponse verifyEmailGet(@RequestParam("token") String token) {
        return authService.verifyEmail(token);
    }

    @PostMapping("/resend-verification")
    public AuthMessageResponse resendVerification(@Valid @RequestBody ResendVerificationRequest request) {
        return authService.resendVerificationEmail(request.email());
    }

    @PostMapping("/forgot-password")
    public AuthMessageResponse forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        return authService.requestPasswordReset(request.email());
    }

    /**
     * Local development-only endpoint to inspect the latest reset/verification link
     * when SMTP delivery is disabled and DEV_TOKEN_PREVIEW=true. Returns 404 in production.
     */
    @GetMapping("/dev/email-preview")
    public Map<String, String> getDevEmailPreview(@RequestParam("email") String email) {
        String url = authService.getDevEmailPreviewUrl(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Preview not available"));
        return Map.of("actionUrl", url);
    }

    @PostMapping("/reset-password")
    public AuthMessageResponse resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        return authService.resetPassword(request.token(), request.newPassword());
    }

    @PostMapping("/switch-role")
    public LoginResponse switchRole(@Valid @RequestBody SwitchRoleRequest request) {
        User user = authService.switchRole(
                SecurityUtil.getCurrentUserId(), request.role(), request.email(), request.currentPassword());
        return response(user, authService.generateToken(user));
    }

    /**
     * Changes the password of the currently authenticated user.
     */
    @PostMapping("/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        Long currentUserId = SecurityUtil.getCurrentUserId();
        authService.changePassword(currentUserId, request.currentPassword(), request.newPassword());
    }

    private LoginResponse response(User user, String token) {
        return new LoginResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                token,
                Set.copyOf(user.getRoles()),
                user.isEmailVerified(),
                user.getAuthProvider() != null ? user.getAuthProvider() : "LOCAL"
        );
    }
}
