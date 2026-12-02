package com.example.rental_management.auth;

import com.example.rental_management.auth.service.AuthService;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import com.example.rental_management.auth.repository.EmailVerificationTokenRepository;
import com.example.rental_management.auth.repository.PasswordResetTokenRepository;
import com.example.rental_management.auth.service.EmailService;
import com.example.rental_management.auth.service.GoogleAuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceRoleSwitchTest {
    @Mock UserRepository userRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock JwtService jwtService;
    @Mock EmailService emailService;
    @Mock GoogleAuthService googleAuthService;
    @Mock EmailVerificationTokenRepository emailVerificationTokenRepository;
    @Mock PasswordResetTokenRepository passwordResetTokenRepository;
    @InjectMocks AuthService authService;

    private User user;

    @BeforeEach
    void setUp() {
        user = new User();
        user.setId(42L);
        user.setName("Workspace User");
        user.setEmail("workspace@example.test");
        user.setRole(Role.TENANT);
        user.setRoles(EnumSet.of(Role.TENANT, Role.OWNER));
        user.setStatus("ACTIVE");
        user.setCreatedAt(LocalDateTime.now());
        user.setUpdatedAt(LocalDateTime.now());
    }

    @Test
    void switchRoleChangesActiveRoleOnlyWithinAssignedRoles() {
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        user.setPasswordHash("encoded-current");
        when(passwordEncoder.matches("current-password", "encoded-current")).thenReturn(true);
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        User updated = authService.switchRole(42L, Role.OWNER, "workspace@example.test", "current-password");

        assertEquals(Role.OWNER, updated.getRole());
        assertEquals(EnumSet.of(Role.TENANT, Role.OWNER), updated.getRoles());
        verify(userRepository).save(user);
    }

    @Test
    void switchRoleRejectsRoleNotAssignedToAccount() {
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        user.setPasswordHash("encoded-current");
        when(passwordEncoder.matches("current-password", "encoded-current")).thenReturn(true);
        assertThrows(AccessDeniedException.class, () -> authService.switchRole(42L, Role.MANAGER, "workspace@example.test", "current-password"));
        assertEquals(Role.TENANT, user.getRole());
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void switchRoleRequiresMatchingEmailAndPassword() {
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        user.setPasswordHash("encoded-current");
        when(passwordEncoder.matches("wrong-password", "encoded-current")).thenReturn(false);

        assertThrows(IllegalArgumentException.class, () ->
                authService.switchRole(42L, Role.OWNER, "workspace@example.test", "wrong-password"));
        assertEquals(Role.TENANT, user.getRole());
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void switchRoleRequiresEmailToMatchAuthenticatedAccount() {
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        user.setPasswordHash("encoded-current");

        assertThrows(IllegalArgumentException.class, () ->
                authService.switchRole(42L, Role.OWNER, "another@example.test", "current-password"));
        assertEquals(Role.TENANT, user.getRole());
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void publicRegistrationAssignsTenantAndRejectsPrivilegedRoles() {
        when(userRepository.existsByEmailIgnoreCase(anyString())).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("encoded-password");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        // Public registration succeeds for TENANT and OWNER
        User registered = authService.register("New Account", "tenant@example.test", "SecurePass1!", null, Role.TENANT);
        assertEquals(Role.TENANT, registered.getRole());
        assertEquals(EnumSet.of(Role.TENANT), registered.getRoles());

        User registeredOwner = authService.register("New Owner", "owner@example.test", "SecurePass1!", null, Role.OWNER);
        assertEquals(Role.OWNER, registeredOwner.getRole());
        assertEquals(EnumSet.of(Role.OWNER), registeredOwner.getRoles());

        // Admin and staff roles must still be rejected
        for (Role privilegedRole : new Role[]{Role.ADMIN, Role.MANAGER, Role.MAINTENANCE_STAFF}) {
            assertThrows(IllegalArgumentException.class, () ->
                    authService.register("New Account", privilegedRole.name().toLowerCase() + "@example.test",
                            "SecurePass1!", null, privilegedRole));
        }
    }

    @Test
    void registrationRejectsDuplicateEmailIgnoringCase() {
        when(userRepository.existsByEmailIgnoreCase("person@example.test")).thenReturn(true);

        assertThrows(IllegalArgumentException.class, () -> authService.register(
                "Person", " PERSON@Example.Test ", "SecurePass1!", null, Role.TENANT));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void loginNormalizesEmailAndRejectsIncorrectPassword() {
        when(userRepository.findByEmailIgnoreCase("workspace@example.test")).thenReturn(Optional.of(user));
        user.setPasswordHash("encoded-current");
        when(passwordEncoder.matches("wrong-password", "encoded-current")).thenReturn(false);

        assertThrows(IllegalArgumentException.class, () ->
                authService.login(" Workspace@Example.Test ", "wrong-password"));
        verify(userRepository).findByEmailIgnoreCase("workspace@example.test");
    }

    @Test
    void changePasswordRequiresMatchingCurrentPassword() {
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        user.setPasswordHash("encoded-current");
        when(passwordEncoder.matches("wrong-current", "encoded-current")).thenReturn(false);

        assertThrows(IllegalArgumentException.class, () ->
                authService.changePassword(42L, "wrong-current", "new-password-long"));
        verify(passwordEncoder, never()).encode(anyString());
        verify(userRepository, never()).save(any(User.class));
    }
}
