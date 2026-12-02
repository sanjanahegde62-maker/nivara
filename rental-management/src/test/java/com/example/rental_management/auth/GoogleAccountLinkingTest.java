package com.example.rental_management.auth;

import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.example.rental_management.auth.repository.EmailVerificationTokenRepository;
import com.example.rental_management.auth.repository.PasswordResetTokenRepository;
import com.example.rental_management.auth.service.AuthService;
import com.example.rental_management.auth.service.EmailService;
import com.example.rental_management.auth.service.GoogleAuthService;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.service.GeocodingService;
import com.example.rental_management.property.service.PropertyService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GoogleAccountLinkingTest {

    @Mock UserRepository userRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock EmailService emailService;
    @Mock GoogleAuthService googleAuthService;
    @Mock EmailVerificationTokenRepository emailVerificationTokenRepository;
    @Mock PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock PropertyRepository propertyRepository;
    @Mock PropertyManagerRepository propertyManagerRepository;
    @Mock GeocodingService geocodingService;

    private JwtService jwtService;
    private AuthService authService;
    private PropertyService propertyService;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService("0123456789abcdef0123456789abcdef0123456789abcdef", 3600000L);
        authService = new AuthService(
                userRepository,
                passwordEncoder,
                jwtService,
                emailService,
                googleAuthService,
                emailVerificationTokenRepository,
                passwordResetTokenRepository
        );
        ReflectionTestUtils.setField(authService, "propertyRepository", propertyRepository);
        propertyService = new PropertyService(propertyRepository, propertyManagerRepository, geocodingService);
    }

    @Test
    @DisplayName("Google login with existing local OWNER account links Google ID, preserves ID & role, and keeps properties visible")
    void googleLogin_existingLocalOwnerAccount_linksAndPreservesProperties() {
        User existingOwner = new User();
        existingOwner.setId(10L);
        existingOwner.setName("Original Owner");
        existingOwner.setEmail("owner@nivara.test");
        existingOwner.setPasswordHash("bcrypt-hash");
        existingOwner.setAuthProvider("LOCAL");
        existingOwner.setRole(Role.OWNER);
        existingOwner.setRoles(EnumSet.of(Role.OWNER));
        existingOwner.setStatus("ACTIVE");
        existingOwner.setEmailVerified(true);

        Property prop1 = new Property();
        prop1.setId(100L);
        prop1.setName("Ivory Heights");
        prop1.setOwner(existingOwner);

        when(googleAuthService.verifyToken("google-token"))
                .thenReturn(new GoogleUserInfo("google-sub-10", "owner@nivara.test", "Original Owner", true));
        when(userRepository.findByGoogleId("google-sub-10")).thenReturn(Optional.empty());
        when(userRepository.findAllByNormalizedEmail("owner@nivara.test")).thenReturn(List.of(existingOwner));
        when(propertyRepository.findByOwnerId(10L)).thenReturn(List.of(prop1));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User result = authService.googleLoginOrRegister("google-token", null);

        // Preserves original user ID and OWNER role
        assertEquals(10L, result.getId());
        assertEquals(Role.OWNER, result.getRole());
        assertTrue(result.getRoles().contains(Role.OWNER));
        assertEquals("google-sub-10", result.getGoogleId());
        assertEquals("BOTH", result.getAuthProvider());

        // JWT carries original ID and OWNER role
        String token = authService.generateToken(result);
        assertEquals("10", jwtService.extractUserId(token));
        assertEquals("OWNER", jwtService.extractRole(token));

        // Existing properties remain visible under this user ID
        List<Property> properties = propertyService.getMyProperties(Long.parseLong(jwtService.extractUserId(token)));
        assertEquals(1, properties.size());
        assertEquals("Ivory Heights", properties.get(0).getName());
    }

    @Test
    @DisplayName("Google login with already-linked Google identity authenticates existing user without creating duplicates")
    void googleLogin_alreadyLinkedGoogleIdentity_returnsExistingUser() {
        User linkedUser = new User();
        linkedUser.setId(15L);
        linkedUser.setEmail("owner@nivara.test");
        linkedUser.setGoogleId("google-sub-15");
        linkedUser.setAuthProvider("BOTH");
        linkedUser.setRole(Role.OWNER);
        linkedUser.setRoles(EnumSet.of(Role.OWNER));
        linkedUser.setStatus("ACTIVE");
        linkedUser.setEmailVerified(true);

        when(googleAuthService.verifyToken("google-token"))
                .thenReturn(new GoogleUserInfo("google-sub-15", "owner@nivara.test", "Owner", true));
        when(userRepository.findByGoogleId("google-sub-15")).thenReturn(Optional.of(linkedUser));
        when(userRepository.findAllByNormalizedEmail("owner@nivara.test")).thenReturn(List.of(linkedUser));

        User result = authService.googleLoginOrRegister("google-token", null);

        assertEquals(15L, result.getId());
        assertEquals(Role.OWNER, result.getRole());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("Google login for genuinely new user creates TENANT account")
    void googleLogin_newUser_createsTenantAccount() {
        when(googleAuthService.verifyToken("new-token"))
                .thenReturn(new GoogleUserInfo("google-sub-new", "newuser@nivara.test", "New User", true));
        when(userRepository.findByGoogleId("google-sub-new")).thenReturn(Optional.empty());
        when(userRepository.findAllByNormalizedEmail("newuser@nivara.test")).thenReturn(List.of());
        when(userRepository.findByEmailIgnoreCase("newuser@nivara.test")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(99L);
            return u;
        });

        User created = authService.googleLoginOrRegister("new-token", Role.OWNER);

        assertEquals(99L, created.getId());
        assertEquals(Role.TENANT, created.getRole());
        assertEquals("GOOGLE", created.getAuthProvider());
        assertEquals("google-sub-new", created.getGoogleId());
    }

    @Test
    @DisplayName("Reconciles duplicate Google-only shell back to original property-owning local account with same verified email")
    void googleLogin_duplicateShellExists_reconcilesToOriginalOwnerAccount() {
        // Original local OWNER account with mixed-case email & properties
        User originalOwner = new User();
        originalOwner.setId(1L);
        originalOwner.setName("Original Owner");
        originalOwner.setEmail("Owner@Nivara.test");
        originalOwner.setPasswordHash("bcrypt-hash");
        originalOwner.setAuthProvider("LOCAL");
        originalOwner.setRole(Role.OWNER);
        originalOwner.setRoles(EnumSet.of(Role.OWNER));
        originalOwner.setStatus("ACTIVE");
        originalOwner.setEmailVerified(true);

        // Duplicate Google-only TENANT shell created earlier with 0 properties
        User duplicateShell = new User();
        duplicateShell.setId(25L);
        duplicateShell.setName("Owner");
        duplicateShell.setEmail("owner@nivara.test");
        duplicateShell.setPasswordHash(null);
        duplicateShell.setAuthProvider("GOOGLE");
        duplicateShell.setGoogleId("google-sub-dup");
        duplicateShell.setRole(Role.TENANT);
        duplicateShell.setRoles(EnumSet.of(Role.TENANT));
        duplicateShell.setStatus("ACTIVE");
        duplicateShell.setEmailVerified(true);

        Property ownedProperty = new Property();
        ownedProperty.setId(200L);
        ownedProperty.setName("Oakwood Villa");
        ownedProperty.setOwner(originalOwner);

        when(googleAuthService.verifyToken("dup-token"))
                .thenReturn(new GoogleUserInfo("google-sub-dup", "owner@nivara.test", "Owner", true));
        when(userRepository.findByGoogleId("google-sub-dup")).thenReturn(Optional.of(duplicateShell));
        when(userRepository.findAllByNormalizedEmail("owner@nivara.test")).thenReturn(List.of(originalOwner, duplicateShell));
        when(propertyRepository.findByOwnerId(25L)).thenReturn(List.of());
        when(propertyRepository.findByOwnerId(1L)).thenReturn(List.of(ownedProperty));
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User result = authService.googleLoginOrRegister("dup-token", null);

        // Authenticated as original ID=1 OWNER
        assertEquals(1L, result.getId());
        assertEquals(Role.OWNER, result.getRole());
        assertEquals("google-sub-dup", result.getGoogleId());
        assertEquals("BOTH", result.getAuthProvider());

        // Duplicate shell was safely unlinked and marked MERGED without deleting data
        assertNull(duplicateShell.getGoogleId());
        assertEquals("MERGED", duplicateShell.getStatus());

        // Properties belong to ID=1 and remain visible
        assertEquals(1, propertyService.getMyProperties(result.getId()).size());
    }

    @Test
    @DisplayName("Does NOT merge unrelated accounts with different emails")
    void googleLogin_differentEmails_neverMergesUnrelatedAccounts() {
        User googleUser = new User();
        googleUser.setId(30L);
        googleUser.setEmail("other@nivara.test");
        googleUser.setAuthProvider("GOOGLE");
        googleUser.setGoogleId("google-sub-30");
        googleUser.setRole(Role.TENANT);
        googleUser.setRoles(EnumSet.of(Role.TENANT));
        googleUser.setStatus("ACTIVE");
        googleUser.setEmailVerified(true);

        User ownerUser = new User();
        ownerUser.setId(1L);
        ownerUser.setEmail("owner@nivara.test");
        ownerUser.setRole(Role.OWNER);
        ownerUser.setStatus("ACTIVE");

        when(googleAuthService.verifyToken("token-30"))
                .thenReturn(new GoogleUserInfo("google-sub-30", "other@nivara.test", "Other", true));
        when(userRepository.findByGoogleId("google-sub-30")).thenReturn(Optional.of(googleUser));
        when(userRepository.findAllByNormalizedEmail("other@nivara.test")).thenReturn(List.of(googleUser));

        User result = authService.googleLoginOrRegister("token-30", null);
        assertEquals(30L, result.getId());
        assertNotEquals(1L, result.getId());
    }

    @Test
    @DisplayName("Rejects unverified Google email and suspended accounts safely")
    void googleLogin_unverifiedEmailOrSuspendedAccount_rejected() {
        when(googleAuthService.verifyToken("unverified-token"))
                .thenReturn(new GoogleUserInfo("sub-1", "test@nivara.test", "Test", false));

        assertThrows(IllegalArgumentException.class, () ->
                authService.googleLoginOrRegister("unverified-token", null));

        User suspended = new User();
        suspended.setId(50L);
        suspended.setEmail("suspended@nivara.test");
        suspended.setStatus("SUSPENDED");

        when(googleAuthService.verifyToken("suspended-token"))
                .thenReturn(new GoogleUserInfo("sub-50", "suspended@nivara.test", "Suspended", true));
        when(userRepository.findByGoogleId("sub-50")).thenReturn(Optional.empty());
        when(userRepository.findAllByNormalizedEmail("suspended@nivara.test")).thenReturn(List.of(suspended));

        assertThrows(IllegalArgumentException.class, () ->
                authService.googleLoginOrRegister("suspended-token", null));
    }

    @Test
    @DisplayName("Linked user cannot access another owner's property (IDOR protection preserved)")
    void googleLogin_linkedOwnerCannotAccessOtherOwnersProperty() {
        when(propertyRepository.findByIdAndOwnerId(999L, 10L)).thenReturn(Optional.empty());
        assertThrows(RuntimeException.class, () -> propertyService.getMyProperty(999L, 10L));
    }

    @Test
    @DisplayName("Canonical Owner 1955 with reconciled Google email dawwgjustanother73@gmail.com retains both properties")
    void googleLogin_canonicalOwner1955_authenticatesAndSeesTwoProperties() {
        User canonicalOwner = new User();
        canonicalOwner.setId(1955L);
        canonicalOwner.setName("Owner 1955");
        canonicalOwner.setEmail("dawwgjustanother73@gmail.com");
        canonicalOwner.setGoogleId("google-sub-2010");
        canonicalOwner.setPasswordHash("local-bcrypt-hash");
        canonicalOwner.setAuthProvider("BOTH");
        canonicalOwner.setRole(Role.OWNER);
        canonicalOwner.setRoles(EnumSet.of(Role.OWNER));
        canonicalOwner.setStatus("ACTIVE");
        canonicalOwner.setEmailVerified(true);

        Property prop1 = new Property();
        prop1.setId(1L);
        prop1.setName("Property One");
        prop1.setOwner(canonicalOwner);

        Property prop2 = new Property();
        prop2.setId(2L);
        prop2.setName("Property Two");
        prop2.setOwner(canonicalOwner);

        when(googleAuthService.verifyToken("owner-google-token"))
                .thenReturn(new GoogleUserInfo("google-sub-2010", "dawwgjustanother73@gmail.com", "Owner 1955", true));
        when(userRepository.findByGoogleId("google-sub-2010")).thenReturn(Optional.of(canonicalOwner));
        when(userRepository.findAllByNormalizedEmail("dawwgjustanother73@gmail.com")).thenReturn(List.of(canonicalOwner));
        when(propertyRepository.findByOwnerId(1955L)).thenReturn(List.of(prop1, prop2));

        User authenticated = authService.googleLoginOrRegister("owner-google-token", null);
        assertEquals(1955L, authenticated.getId());
        assertEquals(Role.OWNER, authenticated.getRole());

        String jwt = authService.generateToken(authenticated);
        assertEquals("1955", jwtService.extractUserId(jwt));
        assertEquals("OWNER", jwtService.extractRole(jwt));

        List<Property> properties = propertyService.getMyProperties(Long.parseLong(jwtService.extractUserId(jwt)));
        assertEquals(2, properties.size());
    }

    @Test
    @DisplayName("Dev email preview is only available when mail is disabled and devTokenPreview is enabled")
    void devEmailPreview_onlyExposedInDevModeWhenMailDisabled() {
        com.example.rental_management.auth.service.EmailServiceImpl devEmailService =
                new com.example.rental_management.auth.service.EmailServiceImpl(null);
        ReflectionTestUtils.setField(devEmailService, "mailEnabled", false);
        ReflectionTestUtils.setField(devEmailService, "devTokenPreview", false);
        ReflectionTestUtils.setField(devEmailService, "frontendUrl", "http://localhost:5173");

        devEmailService.sendPasswordResetEmail("dawwgjustanother73@gmail.com", "Owner", "raw-token-abc");
        assertTrue(devEmailService.getDevPreviewUrl("dawwgjustanother73@gmail.com").isEmpty());

        ReflectionTestUtils.setField(devEmailService, "devTokenPreview", true);
        devEmailService.sendPasswordResetEmail("dawwgjustanother73@gmail.com", "Owner", "raw-token-xyz");
        Optional<String> preview = devEmailService.getDevPreviewUrl("dawwgjustanother73@gmail.com");
        assertTrue(preview.isPresent());
        assertTrue(preview.get().contains("/reset-password?token=raw-token-xyz"));

        // Disabled again when mailEnabled=true (production)
        ReflectionTestUtils.setField(devEmailService, "mailEnabled", true);
        assertTrue(devEmailService.getDevPreviewUrl("dawwgjustanother73@gmail.com").isEmpty());
    }
}
