package com.example.rental_management.onboarding.controller;

import com.example.rental_management.auth.dto.GoogleAuthRequest;
import com.example.rental_management.auth.dto.LoginResponse;
import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.onboarding.dto.FirstOwnerSetupRequest;
import com.example.rental_management.onboarding.dto.OnboardingStatusResponse;
import com.example.rental_management.onboarding.dto.OwnerOnboardingResponse;
import com.example.rental_management.onboarding.dto.OwnerOnboardingSubmitRequest;
import com.example.rental_management.onboarding.service.OwnerOnboardingService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
public class OwnerOnboardingController {

    private final OwnerOnboardingService onboardingService;
    private final JwtService jwtService;

    public OwnerOnboardingController(OwnerOnboardingService onboardingService, JwtService jwtService) {
        this.onboardingService = onboardingService;
        this.jwtService = jwtService;
    }

    /**
     * Public endpoint indicating whether an active Owner already exists in this installation.
     */
    @GetMapping("/auth/onboarding-status")
    public OnboardingStatusResponse getOnboardingStatus() {
        return onboardingService.getOnboardingStatus();
    }

    /**
     * Public endpoint for initial Owner setup on a fresh installation with no existing Owner.
     * Permanently closes once an active Owner exists.
     */
    @PostMapping("/auth/first-owner-setup")
    @ResponseStatus(HttpStatus.CREATED)
    public LoginResponse setupInitialOwner(@Valid @RequestBody FirstOwnerSetupRequest request) {
        User owner = onboardingService.setupInitialOwner(request);
        String token = jwtService.generateToken(owner);
        return toLoginResponse(owner, token);
    }

    /**
     * Public endpoint for initial Owner setup via Google Sign-In on a fresh installation.
     * Permanently closes once an active Owner exists.
     */
    @PostMapping("/auth/first-owner-setup/google")
    @ResponseStatus(HttpStatus.CREATED)
    public LoginResponse setupInitialOwnerWithGoogle(@Valid @RequestBody GoogleAuthRequest request) {
        User owner = onboardingService.setupInitialOwnerWithGoogle(request.idToken());
        String token = jwtService.generateToken(owner);
        return toLoginResponse(owner, token);
    }

    /**
     * Public endpoint for prospective additional owners to submit an onboarding request.
     */
    @PostMapping("/auth/owner-onboarding")
    @ResponseStatus(HttpStatus.CREATED)
    public OwnerOnboardingResponse submitOnboarding(@Valid @RequestBody OwnerOnboardingSubmitRequest request) {
        return onboardingService.submitOnboarding(request);
    }

    /**
     * Controlled one-time operational endpoint to provision the platform ADMIN account.
     * Requires app.admin.bootstrap-enabled=true and matching X-Admin-Bootstrap-Secret header.
     */
    @PostMapping("/admin/bootstrap")
    @ResponseStatus(HttpStatus.CREATED)
    public LoginResponse bootstrapAdmin(
            @RequestHeader(value = "X-Admin-Bootstrap-Secret", required = false) String bootstrapSecret,
            @RequestBody Map<String, String> payload) {
        User admin = onboardingService.bootstrapInitialAdmin(
                bootstrapSecret,
                payload.get("name"),
                payload.get("email"),
                payload.get("password")
        );
        String token = jwtService.generateToken(admin);
        return toLoginResponse(admin, token);
    }

    /**
     * Authenticated user (e.g. TENANT) submits an application to become an Owner.
     */
    @PostMapping("/owner-onboarding/apply")
    @ResponseStatus(HttpStatus.CREATED)
    public OwnerOnboardingResponse applyForOwner(@Valid @RequestBody OwnerOnboardingSubmitRequest request) {
        Long userId = SecurityUtil.getCurrentUserId();
        return onboardingService.submitAuthenticatedApplication(userId, request);
    }

    /**
     * Authenticated user views their own owner application status and decision history.
     */
    @GetMapping("/owner-onboarding/my")
    public List<OwnerOnboardingResponse> myApplications() {
        Long userId = SecurityUtil.getCurrentUserId();
        return onboardingService.getMyApplications(userId);
    }

    /**
     * List onboarding applications. Accessible only by platform ADMIN.
     */
    @GetMapping("/owner-onboarding")
    public List<OwnerOnboardingResponse> listRequests(@RequestParam(value = "status", required = false) String status) {
        requireAdmin();
        return onboardingService.listRequests(status);
    }

    /**
     * Approve an owner onboarding application and grant OWNER role. ADMIN only.
     */
    @PostMapping("/owner-onboarding/{id}/approve")
    public OwnerOnboardingResponse approve(@PathVariable Long id) {
        requireAdmin();
        Long reviewerId = SecurityUtil.getCurrentUserId();
        return onboardingService.approveRequest(id, reviewerId);
    }

    /**
     * Reject an owner onboarding application. ADMIN only.
     */
    @PostMapping("/owner-onboarding/{id}/reject")
    public OwnerOnboardingResponse reject(@PathVariable Long id, @RequestBody(required = false) Map<String, String> body) {
        requireAdmin();
        Long reviewerId = SecurityUtil.getCurrentUserId();
        String reason = body != null ? body.get("reason") : null;
        return onboardingService.rejectRequest(id, reviewerId, reason);
    }

    /**
     * Development-only owner provisioning endpoint — restricted to ADMIN and explicit dev config.
     */
    @PostMapping("/owner-onboarding/dev-bootstrap")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> devBootstrap(@RequestBody Map<String, String> payload) {
        requireAdmin();
        String name = payload.getOrDefault("name", "Initial Owner");
        String email = payload.get("email");
        String password = payload.get("password");

        if (email == null || email.isBlank() || password == null || password.isBlank()) {
            throw new IllegalArgumentException("email and password are required for bootstrapping");
        }

        User user = onboardingService.devBootstrapInitialOwner(name, email, password);
        return Map.of(
                "message", "Owner successfully provisioned",
                "userId", user.getId(),
                "email", user.getEmail(),
                "role", user.getRole().name()
        );
    }

    private void requireAdmin() {
        Role role = SecurityUtil.getCurrentUserRole();
        if (role != Role.ADMIN) {
            throw new AccessDeniedException("Only platform administrators can review owner onboarding requests");
        }
    }

    private LoginResponse toLoginResponse(User user, String token) {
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
