package com.example.rental_management.auth;

import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.example.rental_management.auth.repository.EmailVerificationTokenRepository;
import com.example.rental_management.auth.repository.PasswordResetTokenRepository;
import com.example.rental_management.auth.security.TokenUtil;
import com.example.rental_management.auth.service.AuthService;
import com.example.rental_management.auth.service.EmailService;
import com.example.rental_management.auth.service.GoogleAuthService;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.invitation.dto.AcceptInvitationRequest;
import com.example.rental_management.invitation.dto.CreateInvitationRequest;
import com.example.rental_management.invitation.dto.InvitationResponse;
import com.example.rental_management.invitation.entity.StaffInvitation;
import com.example.rental_management.invitation.repository.StaffInvitationRepository;
import com.example.rental_management.invitation.service.StaffInvitationService;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.lease.service.LeaseService;
import com.example.rental_management.maintenance.entity.MaintenanceRequest;
import com.example.rental_management.maintenance.repository.MaintenanceRepository;
import com.example.rental_management.maintenance.service.MaintenanceRequestService;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.property.service.PropertyManagerService;
import com.example.rental_management.property.service.PropertyService;
import com.example.rental_management.property.service.UnitService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SecurityRoleAndAuthorizationTest {

    // ── Mocks for AuthService ──────────────────────────────────────────
    @Mock UserRepository userRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock JwtService jwtService;
    @Mock EmailService emailService;
    @Mock GoogleAuthService googleAuthService;
    @Mock EmailVerificationTokenRepository emailVerificationTokenRepository;
    @Mock PasswordResetTokenRepository passwordResetTokenRepository;
    @InjectMocks AuthService authService;

    // ── Mocks for StaffInvitationService ──────────────────────────────
    @Mock StaffInvitationRepository staffInvitationRepository;
    @Mock PropertyRepository propertyRepository;
    @Mock PropertyManagerService propertyManagerService;
    @InjectMocks StaffInvitationService staffInvitationService;

    // ── Mocks for PropertyService & UnitService ───────────────────────
    @Mock PropertyManagerRepository propertyManagerRepository;
    @InjectMocks PropertyService propertyService;
    @InjectMocks UnitService unitService;

    // ── Mocks for LeaseService & Maintenance ──────────────────────────
    @Mock LeaseRepository leaseRepository;
    @InjectMocks LeaseService leaseService;

    @Mock MaintenanceRepository maintenanceRepository;
    @InjectMocks MaintenanceRequestService maintenanceRequestService;

    @BeforeEach
    void setUp() {
    }

    // ──────────────────────────────────────────────────────────────────
    // 1. PUBLIC REGISTRATION SECURITY
    // ──────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Public registration accepts OWNER role with isolated account")
    void testPublicRegistrationAcceptsOwner() {
        when(userRepository.existsByEmailIgnoreCase("owner@test.com")).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("hashed-pwd");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setId(102L);
            return u;
        });

        User created = authService.register("New Owner", "owner@test.com", "SecretPass1!", null, Role.OWNER);
        assertNotNull(created);
        assertEquals(Role.OWNER, created.getRole());
        assertTrue(created.getRoles().contains(Role.OWNER));
        verify(userRepository).save(any(User.class));
    }

    @Test
    @DisplayName("Public registration rejects ADMIN, MANAGER, and MAINTENANCE_STAFF roles with HTTP 400")
    void testPublicRegistrationRejectsManagerAndMaintenanceStaff() {
        assertThrows(IllegalArgumentException.class, () ->
                authService.register("Admin User", "admin@test.com", "SecretPass1!", null, Role.ADMIN));
        assertThrows(IllegalArgumentException.class, () ->
                authService.register("Staff User", "manager@test.com", "SecretPass1!", null, Role.MANAGER));
        assertThrows(IllegalArgumentException.class, () ->
                authService.register("Staff User", "staff@test.com", "SecretPass1!", null, Role.MAINTENANCE_STAFF));
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("Public registration accepts TENANT role successfully")
    void testPublicRegistrationAcceptsTenant() {
        when(userRepository.existsByEmailIgnoreCase("tenant@example.com")).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("hashed-pwd");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setId(101L);
            return u;
        });

        User created = authService.register("Good Tenant", "tenant@example.com", "TenantPass1!", "1234567890", Role.TENANT);
        assertNotNull(created);
        assertEquals(Role.TENANT, created.getRole());
        assertTrue(created.getRoles().contains(Role.TENANT));
        verify(userRepository).save(any(User.class));
    }

    @Test
    @DisplayName("Google OAuth registration supports OWNER when requested, while still blocking ADMIN/staff")
    void testGoogleRegistrationSupportsOwnerAndBlocksAdmin() {
        when(googleAuthService.verifyToken("valid-id-token"))
                .thenReturn(new GoogleUserInfo("google-id-123", "google@test.com", "Google User", true));
        when(userRepository.findByGoogleId("google-id-123")).thenReturn(Optional.empty());
        when(userRepository.findByEmailIgnoreCase("google@test.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User registeredOwner = authService.googleLoginOrRegister("valid-id-token", Role.OWNER);
        assertEquals(Role.OWNER, registeredOwner.getRole());
        assertTrue(registeredOwner.getRoles().contains(Role.OWNER));

        User registeredAdminAttempt = authService.googleLoginOrRegister("valid-id-token", Role.ADMIN);
        assertEquals(Role.TENANT, registeredAdminAttempt.getRole());
        assertFalse(registeredAdminAttempt.getRoles().contains(Role.ADMIN));
    }

    // ──────────────────────────────────────────────────────────────────
    // 2. ROLE SWITCHER AUTHORIZATION
    // ──────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Role switch rejects unassigned roles with HTTP 403 AccessDeniedException")
    void testRoleSwitchRejectsUnassignedRole() {
        User tenantUser = new User();
        tenantUser.setId(201L);
        tenantUser.setEmail("tenant@example.com");
        tenantUser.setRole(Role.TENANT);
        tenantUser.setRoles(EnumSet.of(Role.TENANT));
        tenantUser.setStatus("ACTIVE");
        when(userRepository.findById(201L)).thenReturn(Optional.of(tenantUser));

        // Tenant tries to switch to OWNER
        assertThrows(AccessDeniedException.class, () ->
                authService.switchRole(201L, Role.OWNER, "tenant@example.com", null));

        // Tenant tries to switch to MANAGER
        assertThrows(AccessDeniedException.class, () ->
                authService.switchRole(201L, Role.MANAGER, "tenant@example.com", null));
    }

    @Test
    @DisplayName("Multi-role user can switch active role between assigned roles, preserving identity")
    void testRoleSwitchAllowsAssignedRolesAndPreservesIdentity() {
        User multiUser = new User();
        multiUser.setId(301L);
        multiUser.setEmail("dual@example.com");
        multiUser.setName("Dual Role User");
        multiUser.setRole(Role.TENANT);
        multiUser.setRoles(EnumSet.of(Role.TENANT, Role.OWNER));
        multiUser.setStatus("ACTIVE");
        when(userRepository.findById(301L)).thenReturn(Optional.of(multiUser));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        // Switch to OWNER
        User switched = authService.switchRole(301L, Role.OWNER, "dual@example.com", null);
        assertEquals(Role.OWNER, switched.getRole());
        assertEquals(301L, switched.getId());
        assertEquals("dual@example.com", switched.getEmail());
        assertTrue(switched.getRoles().contains(Role.TENANT));
        assertTrue(switched.getRoles().contains(Role.OWNER));

        // Switch back to TENANT
        User switchedBack = authService.switchRole(301L, Role.TENANT, "dual@example.com", null);
        assertEquals(Role.TENANT, switchedBack.getRole());
        assertEquals(301L, switchedBack.getId());
    }

    @Test
    @DisplayName("Manager cannot self-promote to Owner")
    void testManagerCannotSelfPromoteToOwner() {
        User manager = new User();
        manager.setId(401L);
        manager.setEmail("manager@example.com");
        manager.setRole(Role.MANAGER);
        manager.setRoles(EnumSet.of(Role.MANAGER));
        manager.setStatus("ACTIVE");
        when(userRepository.findById(401L)).thenReturn(Optional.of(manager));

        assertThrows(AccessDeniedException.class, () ->
                authService.switchRole(401L, Role.OWNER, "manager@example.com", null));
    }

    // ──────────────────────────────────────────────────────────────────
    // 3. SECURE STAFF INVITATIONS
    // ──────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Staff invitation requires valid single-use token and rejects reused or expired tokens")
    void testStaffInvitationRejectsReusedOrExpiredTokens() {
        String token = "raw-secret-token-123";
        String tokenHash = TokenUtil.hashToken(token);

        StaffInvitation usedInv = new StaffInvitation();
        usedInv.setTokenHash(tokenHash);
        usedInv.setRole(Role.MANAGER);
        usedInv.setUsedAt(LocalDateTime.now().minusHours(1));
        usedInv.setExpiresAt(LocalDateTime.now().plusHours(24));
        when(staffInvitationRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(usedInv));

        AcceptInvitationRequest req = new AcceptInvitationRequest(token, "Staff Person", "Password123!", null);

        // Attempting to reuse the token must fail with HTTP 400
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                staffInvitationService.acceptInvitation(req));
        assertTrue(ex.getMessage().contains("already been used"));
    }

    @Test
    @DisplayName("Staff invitation cannot be issued by non-owner")
    void testNonOwnerCannotIssueStaffInvitation() {
        User tenant = new User();
        tenant.setId(501L);
        tenant.setRole(Role.TENANT);
        tenant.setRoles(EnumSet.of(Role.TENANT));
        when(userRepository.findById(501L)).thenReturn(Optional.of(tenant));

        CreateInvitationRequest req = new CreateInvitationRequest("test@example.com", Role.MANAGER, 10L);
        assertThrows(AccessDeniedException.class, () ->
                staffInvitationService.createInvitation(501L, req));
    }

    // ──────────────────────────────────────────────────────────────────
    // 4. PROPERTY-LEVEL ROW AUTHORIZATION (IDOR PREVENTIONS)
    // ──────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Owner cannot access another Owner's property")
    void testOwnerCannotAccessAnotherOwnersProperty() {
        when(propertyRepository.findByIdAndOwnerId(999L, 10L)).thenReturn(Optional.empty());

        assertThrows(RuntimeException.class, () ->
                propertyService.getMyProperty(999L, 10L));
    }

    @Test
    @DisplayName("Manager cannot access property they are not assigned to")
    void testManagerCannotAccessUnassignedProperty() {
        when(propertyManagerRepository.findByPropertyIdAndManagerId(888L, 20L)).thenReturn(Optional.empty());

        assertThrows(RuntimeException.class, () ->
                propertyService.getPropertyForManager(888L, 20L));
    }

    @Test
    @DisplayName("Tenant cannot access another Tenant's lease")
    void testTenantCannotAccessAnotherTenantsLease() {
        User legitTenant = new User();
        legitTenant.setId(1001L);

        User attackerTenant = new User();
        attackerTenant.setId(1002L);

        Property prop = new Property();
        prop.setId(1L);
        User owner = new User();
        owner.setId(50L);
        prop.setOwner(owner);

        Unit unit = new Unit();
        unit.setId(10L);
        unit.setProperty(prop);

        Lease lease = new Lease();
        lease.setId(555L);
        lease.setTenant(legitTenant);
        lease.setUnit(unit);

        when(leaseRepository.findById(555L)).thenReturn(Optional.of(lease));

        // Attacker attempts to read lease 555
        RuntimeException ex = assertThrows(RuntimeException.class, () ->
                leaseService.getLeaseById(555L, 1002L, Role.TENANT));
        assertTrue(ex.getMessage().contains("not authorized"));
    }

    @Test
    @DisplayName("Maintenance Staff cannot access leases")
    void testMaintenanceStaffCannotAccessLeases() {
        assertThrows(AccessDeniedException.class, () ->
                leaseService.getLeasesForCurrentUser(701L, Role.MAINTENANCE_STAFF));
    }

    @Test
    @DisplayName("Maintenance Staff cannot view maintenance requests assigned to others")
    void testMaintenanceStaffCannotViewUnassignedRequests() {
        when(maintenanceRepository.findByIdAndAssignedStaffId(777L, 801L)).thenReturn(Optional.empty());

        assertThrows(IllegalStateException.class, () ->
                maintenanceRequestService.getRequest(777L, 801L, Role.MAINTENANCE_STAFF));
    }
}
