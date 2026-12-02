package com.example.rental_management.auth;

import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.example.rental_management.auth.service.GoogleAuthService;
import com.example.rental_management.onboarding.dto.FirstOwnerSetupRequest;
import com.example.rental_management.onboarding.dto.OnboardingStatusResponse;
import com.example.rental_management.onboarding.dto.OwnerOnboardingResponse;
import com.example.rental_management.onboarding.dto.OwnerOnboardingSubmitRequest;
import com.example.rental_management.onboarding.entity.OwnerOnboardingRequest;
import com.example.rental_management.onboarding.repository.OwnerOnboardingRepository;
import com.example.rental_management.onboarding.service.OwnerOnboardingService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.EnumSet;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FirstOwnerBootstrapAndOnboardingTest {

    @Mock
    OwnerOnboardingRepository onboardingRepository;
    @Mock
    UserRepository userRepository;
    @Mock
    PasswordEncoder passwordEncoder;
    @Mock
    GoogleAuthService googleAuthService;

    private OwnerOnboardingService onboardingService;

    @BeforeEach
    void setUp() {
        onboardingService = new OwnerOnboardingService(onboardingRepository, userRepository, passwordEncoder);
        ReflectionTestUtils.setField(onboardingService, "googleAuthService", googleAuthService);
    }

    @Test
    @DisplayName("Fresh installation with legacy setup disabled reports setupRequired=false; when enabled with no Owner reports setupRequired=true")
    void freshInstallation_reportsSetupRequiredTrue() {
        when(userRepository.existsActiveOwner()).thenReturn(false);

        OnboardingStatusResponse disabledStatus = onboardingService.getOnboardingStatus();
        assertFalse(disabledStatus.setupRequired());

        ReflectionTestUtils.setField(onboardingService, "legacyFirstOwnerSetupEnabled", true);
        OnboardingStatusResponse status = onboardingService.getOnboardingStatus();
        assertFalse(status.hasOwner());
        assertTrue(status.setupRequired());
    }

    @Test
    @DisplayName("Legacy first-owner setup is disabled by default; when explicitly enabled it allows initial Owner then permanently closes")
    void freshInstallation_allowsFirstOwnerThenBlocksSecond() {
        FirstOwnerSetupRequest req = new FirstOwnerSetupRequest(
                "First Owner", "first@nivara.test", "StrongPass1!", "9876543210", "Apex Living");

        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> onboardingService.setupInitialOwner(req));

        ReflectionTestUtils.setField(onboardingService, "legacyFirstOwnerSetupEnabled", true);
        when(userRepository.existsActiveOwner()).thenReturn(false);
        when(userRepository.findAllByNormalizedEmail("first@nivara.test")).thenReturn(List.of());
        when(userRepository.findByEmailIgnoreCase("first@nivara.test")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("StrongPass1!")).thenReturn("encoded-hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(1L);
            return u;
        });

        User created = onboardingService.setupInitialOwner(req);
        assertEquals(1L, created.getId());
        assertEquals(Role.OWNER, created.getRole());
        assertTrue(created.getRoles().contains(Role.OWNER));
        assertTrue(created.isEmailVerified());
        assertEquals("ACTIVE", created.getStatus());

        // Now an active Owner exists -> subsequent setup attempt must be blocked
        when(userRepository.existsActiveOwner()).thenReturn(true);
        FirstOwnerSetupRequest secondReq = new FirstOwnerSetupRequest(
                "Second Owner", "second@nivara.test", "StrongPass1!", null, null);

        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> onboardingService.setupInitialOwner(secondReq));
        assertTrue(ex.getMessage().contains("already complete"));
    }

    @Test
    @DisplayName("Legacy Google first-owner setup works only when explicitly enabled on fresh installation")
    void freshInstallation_allowsFirstOwnerWithGoogle() {
        ReflectionTestUtils.setField(onboardingService, "legacyFirstOwnerSetupEnabled", true);
        when(googleAuthService.verifyToken("google-id-token"))
                .thenReturn(new GoogleUserInfo("sub-owner-1", "googleowner@nivara.test", "Google Owner", true));
        when(userRepository.existsActiveOwner()).thenReturn(false);
        when(userRepository.findByGoogleId("sub-owner-1")).thenReturn(Optional.empty());
        when(userRepository.findAllByNormalizedEmail("googleowner@nivara.test")).thenReturn(List.of());
        when(userRepository.findByEmailIgnoreCase("googleowner@nivara.test")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(2L);
            return u;
        });

        User owner = onboardingService.setupInitialOwnerWithGoogle("google-id-token");
        assertEquals(Role.OWNER, owner.getRole());
        assertEquals("GOOGLE", owner.getAuthProvider());
        assertEquals("sub-owner-1", owner.getGoogleId());
    }

    @Test
    @DisplayName("Unauthenticated onboarding is disabled (410); authenticated TENANT application stays PENDING until ADMIN approval")
    void additionalOwnerApplication_andApprovalWorkflow() {
        OwnerOnboardingSubmitRequest submitReq = new OwnerOnboardingSubmitRequest(
                "Second Owner", "second@nivara.test", null, "9998887776", "Oak Holdings", 3, "3 apartments");

        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> onboardingService.submitOnboarding(submitReq));

        User applicant = new User();
        applicant.setId(20L);
        applicant.setName("Second Owner");
        applicant.setEmail("second@nivara.test");
        applicant.setStatus("ACTIVE");
        applicant.setRole(Role.TENANT);
        applicant.setRoles(EnumSet.of(Role.TENANT));

        when(userRepository.findById(20L)).thenReturn(Optional.of(applicant));
        when(onboardingRepository.existsByUserIdAndStatus(20L, "PENDING")).thenReturn(false);
        when(onboardingRepository.existsByEmailIgnoreCaseAndStatus("second@nivara.test", "PENDING")).thenReturn(false);
        when(onboardingRepository.save(any(OwnerOnboardingRequest.class))).thenAnswer(inv -> {
            OwnerOnboardingRequest r = inv.getArgument(0);
            r.setId(10L);
            return r;
        });

        OwnerOnboardingResponse submitted = onboardingService.submitAuthenticatedApplication(20L, submitReq);
        assertEquals("PENDING", submitted.status());
        assertEquals("second@nivara.test", submitted.email());
        assertEquals(Role.TENANT, applicant.getRole());

        // Platform Admin approves request #10 (OWNER is denied)
        User existingOwner = new User();
        existingOwner.setId(1L);
        existingOwner.setRole(Role.OWNER);
        existingOwner.setRoles(EnumSet.of(Role.OWNER));
        when(userRepository.findById(1L)).thenReturn(Optional.of(existingOwner));
        assertThrows(AccessDeniedException.class, () -> onboardingService.approveRequest(10L, 1L));

        User platformAdmin = new User();
        platformAdmin.setId(2L);
        platformAdmin.setRole(Role.ADMIN);
        platformAdmin.setRoles(EnumSet.of(Role.ADMIN));

        OwnerOnboardingRequest pendingEntity = new OwnerOnboardingRequest();
        pendingEntity.setId(10L);
        pendingEntity.setUser(applicant);
        pendingEntity.setName("Second Owner");
        pendingEntity.setEmail("second@nivara.test");
        pendingEntity.setStatus("PENDING");

        when(userRepository.findById(2L)).thenReturn(Optional.of(platformAdmin));
        when(onboardingRepository.findById(10L)).thenReturn(Optional.of(pendingEntity));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        OwnerOnboardingResponse approved = onboardingService.approveRequest(10L, 2L);
        assertEquals("APPROVED", approved.status());
        verify(userRepository).save(
                argThat(u -> u.getId().equals(20L) && u.getRole() == Role.OWNER && u.getRoles().contains(Role.OWNER)));
    }

    @Test
    @DisplayName("Tenant or Manager cannot approve owner onboarding requests")
    void nonOwner_cannotApproveOnboardingRequest() {
        User tenant = new User();
        tenant.setId(55L);
        tenant.setRole(Role.TENANT);
        tenant.setRoles(EnumSet.of(Role.TENANT));

        when(userRepository.findById(55L)).thenReturn(Optional.of(tenant));

        assertThrows(AccessDeniedException.class, () -> onboardingService.approveRequest(10L, 55L));
    }
}
