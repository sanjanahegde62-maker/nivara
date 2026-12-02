package com.example.rental_management.security;

import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.example.rental_management.auth.repository.EmailVerificationTokenRepository;
import com.example.rental_management.auth.repository.PasswordResetTokenRepository;
import com.example.rental_management.auth.service.AuthService;
import com.example.rental_management.auth.service.EmailService;
import com.example.rental_management.auth.service.GoogleAuthService;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.common.GlobalExceptionHandler;
import com.example.rental_management.invitation.dto.AcceptInvitationByCodeRequest;
import com.example.rental_management.invitation.entity.StaffInvitation;
import com.example.rental_management.invitation.repository.StaffInvitationRepository;
import com.example.rental_management.invitation.service.StaffInvitationService;
import com.example.rental_management.maintenance.entity.MaintenanceRequest;
import com.example.rental_management.maintenance.repository.MaintenanceRepository;
import com.example.rental_management.maintenance.service.MaintenanceRequestService;
import com.example.rental_management.onboarding.dto.OwnerOnboardingResponse;
import com.example.rental_management.onboarding.dto.OwnerOnboardingSubmitRequest;
import com.example.rental_management.onboarding.entity.OwnerOnboardingRequest;
import com.example.rental_management.onboarding.repository.OwnerOnboardingRepository;
import com.example.rental_management.onboarding.service.OwnerOnboardingService;
import com.example.rental_management.property.controller.PropertyController;
import com.example.rental_management.property.controller.PropertyImageController;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.service.PropertyImageService;
import com.example.rental_management.property.service.PropertyImageServiceImpl;
import com.example.rental_management.property.service.PropertyManagerService;
import com.example.rental_management.property.service.PropertyMapService;
import com.example.rental_management.property.service.PropertyService;
import com.example.rental_management.property.service.UnitService;
import com.example.rental_management.user.controller.UserController;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class MultiOwnerSecurityArchitectureTest {

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Mock private PropertyService propertyService;
    @Mock private PropertyManagerService propertyManagerService;
    @Mock private PropertyManagerRepository propertyManagerRepository;
    @Mock private UnitService unitService;
    @Mock private PropertyImageService propertyImageService;
    @Mock private PropertyMapService propertyMapService;

    @Mock private StaffInvitationRepository invitationRepository;
    @Mock private PropertyRepository propertyRepository;
    @Mock private UserRepository userRepository;
    @Mock private JwtService jwtService;
    @Mock private GoogleAuthService googleAuthService;

    @Mock private OwnerOnboardingRepository onboardingRepository;
    @Mock private EmailVerificationTokenRepository verificationTokenRepository;
    @Mock private PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock private EmailService emailService;
    @Mock private MaintenanceRepository maintenanceRepository;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(Long userId, Role role) {
        var auth = new UsernamePasswordAuthenticationToken(
                userId.toString(),
                null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))
        );
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    @Test
    @DisplayName("Phase 1.1: Owner A cannot delete Owner B's property or physical images")
    void deleteProperty_otherOwner_abortsBeforeDeletingImages() throws Exception {
        PropertyController controller = new PropertyController(
                propertyService, propertyManagerService, propertyManagerRepository,
                unitService, propertyImageService, propertyMapService
        );
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        authenticateAs(2001L, Role.OWNER);
        when(propertyService.getMyProperty(857L, 2001L))
                .thenThrow(new RuntimeException("property not found"));

        mockMvc.perform(delete("/properties/857"))
                .andExpect(status().is4xxClientError());

        verify(propertyImageService, never()).deleteImagesForProperty(anyLong());
        verify(propertyImageService, never()).deleteImagesForProperty(anyLong(), anyLong());
        verify(propertyMapService, never()).removeMap(anyLong(), anyLong(), any());
        verify(propertyService, never()).deleteProperty(anyLong(), anyLong());
    }

    @Test
    @DisplayName("Phase 1.2: Public invitation lookup never leaks inviteCode")
    void invitationLookup_neverLeaksInviteCode() {
        StaffInvitationService service = new StaffInvitationService(
                invitationRepository, propertyRepository, userRepository,
                propertyManagerService, passwordEncoder, jwtService, googleAuthService
        );

        Property prop = new Property();
        prop.setId(857L);
        prop.setName("RNT Realtors");

        StaffInvitation inv = new StaffInvitation();
        inv.setId(1L);
        inv.setEmail("staff@nivara.test");
        inv.setRole(Role.MAINTENANCE_STAFF);
        inv.setProperty(prop);
        inv.setInviteCode("NIV-ABCD-1234");
        inv.setExpiresAt(LocalDateTime.now().plusHours(24));

        when(invitationRepository.findFirstByEmailIgnoreCaseAndUsedAtIsNullOrderByCreatedAtDesc("staff@nivara.test"))
                .thenReturn(Optional.of(inv));

        Map<String, Object> result = service.lookupPendingByEmail("staff@nivara.test");
        assertThat(result).containsEntry("found", true);
        assertThat(result).doesNotContainKey("inviteCode");
        assertThat(result).containsEntry("role", "MAINTENANCE_STAFF");
    }

    @Test
    @DisplayName("Phase 1.2: Existing account cannot be taken over via accept-by-code without valid password or Google")
    void acceptByCode_existingLocalAccountWrongPassword_rejectedWithoutJwt() {
        StaffInvitationService service = new StaffInvitationService(
                invitationRepository, propertyRepository, userRepository,
                propertyManagerService, passwordEncoder, jwtService, googleAuthService
        );

        StaffInvitation inv = new StaffInvitation();
        inv.setId(5L);
        inv.setEmail("victim@nivara.test");
        inv.setRole(Role.MANAGER);
        inv.setInviteCode("NIV-SAFE-9999");
        inv.setPasscodeHash(passwordEncoder.encode("654321"));
        inv.setExpiresAt(LocalDateTime.now().plusHours(24));

        User victim = new User();
        victim.setId(50L);
        victim.setEmail("victim@nivara.test");
        victim.setPasswordHash(passwordEncoder.encode("VictimRealPassword!1"));
        victim.setStatus("ACTIVE");
        victim.setRole(Role.TENANT);
        victim.setRoles(EnumSet.of(Role.TENANT));

        when(invitationRepository.findByInviteCodeIgnoreCase("NIV-SAFE-9999")).thenReturn(Optional.of(inv));
        when(userRepository.findByEmailIgnoreCase("victim@nivara.test")).thenReturn(Optional.of(victim));

        AcceptInvitationByCodeRequest req = new AcceptInvitationByCodeRequest(
                "NIV-SAFE-9999", "654321", "victim@nivara.test", "Attacker", "WrongPassword1!", null, null
        );

        assertThrows(AccessDeniedException.class, () -> service.acceptInvitationByCode(req));
        verify(invitationRepository, never()).markUsedAtomically(anyLong(), any());
        verify(jwtService, never()).generateToken(any());

        // Legacy passcode-less invitation cannot be accepted via code alone
        StaffInvitation noPasscodeInv = new StaffInvitation();
        noPasscodeInv.setId(6L);
        noPasscodeInv.setEmail("newstaff@nivara.test");
        noPasscodeInv.setRole(Role.MAINTENANCE_STAFF);
        noPasscodeInv.setInviteCode("NIV-NOPASS-11");
        noPasscodeInv.setPasscodeHash(null);
        noPasscodeInv.setExpiresAt(LocalDateTime.now().plusHours(24));
        when(invitationRepository.findByInviteCodeIgnoreCase("NIV-NOPASS-11")).thenReturn(Optional.of(noPasscodeInv));

        assertThrows(AccessDeniedException.class, () -> service.acceptInvitationByCode(
                new AcceptInvitationByCodeRequest("NIV-NOPASS-11", "000000", "newstaff@nivara.test", "Staff", "StrongPass!1", null, null)));
    }

    @Test
    @DisplayName("Phase 2 & 3: Admin bootstrap, authenticated owner application, and admin-only approval")
    void ownerApplication_andAdminApproval_preservesExistingUserAndBlocksDuplicates() {
        OwnerOnboardingService service = new OwnerOnboardingService(
                onboardingRepository, userRepository, passwordEncoder
        );
        ReflectionTestUtils.setField(service, "adminBootstrapEnabled", true);
        ReflectionTestUtils.setField(service, "adminBootstrapSecret", "super-strong-bootstrap-secret-32chars!");

        assertThrows(AccessDeniedException.class, () ->
                service.bootstrapInitialAdmin("wrong-secret", "Admin", "admin@nivara.test", "AdminPass!123"));

        when(userRepository.existsActiveAdmin()).thenReturn(false);
        when(userRepository.findByEmailIgnoreCase("admin@nivara.test")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) u.setId(9001L);
            return u;
        });

        User admin = service.bootstrapInitialAdmin(
                "super-strong-bootstrap-secret-32chars!", "Platform Admin", "admin@nivara.test", "AdminPass!123"
        );
        assertThat(admin.getRole()).isEqualTo(Role.ADMIN);
        assertThat(admin.getRoles()).contains(Role.ADMIN);

        // Tenant applies to become an owner — must stay TENANT until approved
        User applicant = new User();
        applicant.setId(3001L);
        applicant.setName("New Owner Applicant");
        applicant.setEmail("applicant@nivara.test");
        applicant.setStatus("ACTIVE");
        applicant.setRole(Role.TENANT);
        applicant.setRoles(EnumSet.of(Role.TENANT));

        when(userRepository.findById(3001L)).thenReturn(Optional.of(applicant));
        when(onboardingRepository.existsByUserIdAndStatus(3001L, "PENDING")).thenReturn(false);
        when(onboardingRepository.existsByEmailIgnoreCaseAndStatus("applicant@nivara.test", "PENDING")).thenReturn(false);
        when(onboardingRepository.save(any(OwnerOnboardingRequest.class))).thenAnswer(inv -> {
            OwnerOnboardingRequest r = inv.getArgument(0);
            if (r.getId() == null) r.setId(77L);
            return r;
        });

        OwnerOnboardingResponse submitted = service.submitAuthenticatedApplication(
                3001L,
                new OwnerOnboardingSubmitRequest("Ignored", "ignored@evil.test", null, "9999999999", "Skyline", 2, "Notes")
        );
        assertThat(submitted.status()).isEqualTo("PENDING");
        assertThat(submitted.email()).isEqualTo("applicant@nivara.test");
        assertThat(submitted.userId()).isEqualTo(3001L);
        assertThat(applicant.getRole()).isEqualTo(Role.TENANT);

        // Duplicate pending application rejected
        when(onboardingRepository.existsByUserIdAndStatus(3001L, "PENDING")).thenReturn(true);
        assertThrows(IllegalArgumentException.class, () -> service.submitAuthenticatedApplication(
                3001L,
                new OwnerOnboardingSubmitRequest("Ignored", "ignored@evil.test", null, null, "Skyline", 2, null)
        ));

        // Admin approves and preserves existing userId 3001L
        OwnerOnboardingRequest pending = new OwnerOnboardingRequest();
        pending.setId(77L);
        pending.setUser(applicant);
        pending.setName("New Owner Applicant");
        pending.setEmail("applicant@nivara.test");
        pending.setStatus("PENDING");

        when(userRepository.findById(9001L)).thenReturn(Optional.of(admin));
        when(onboardingRepository.findById(77L)).thenReturn(Optional.of(pending));

        OwnerOnboardingResponse approved = service.approveRequest(77L, 9001L);
        assertThat(approved.status()).isEqualTo("APPROVED");
        assertThat(applicant.getId()).isEqualTo(3001L);
        assertThat(applicant.getRole()).isEqualTo(Role.OWNER);
        assertThat(applicant.getRoles()).contains(Role.OWNER);

        // Repeated approval rejected
        assertThrows(IllegalStateException.class, () -> service.approveRequest(77L, 9001L));
    }

    @Test
    @DisplayName("Phase 5 & 6: Google-only changePassword requires password setup/reset; unpublished property images blocked")
    void googleOnlyChangePassword_rejected_and_unpublishedImagesDenied() {
        AuthService authService = new AuthService(
                userRepository, passwordEncoder, jwtService, emailService,
                googleAuthService, verificationTokenRepository, passwordResetTokenRepository
        );

        User googleOnly = new User();
        googleOnly.setId(400L);
        googleOnly.setEmail("guser@nivara.test");
        googleOnly.setPasswordHash(null);
        googleOnly.setAuthProvider("GOOGLE");
        when(userRepository.findById(400L)).thenReturn(Optional.of(googleOnly));

        assertThrows(IllegalStateException.class, () ->
                authService.changePassword(400L, "", "NewStrongPass!123"));

        // Unpublished property images blocked for TENANT
        PropertyImageController imageController = new PropertyImageController(propertyImageService);
        authenticateAs(500L, Role.TENANT);
        when(propertyImageService.getImagesForPropertyAuthorized(857L, 500L, Role.TENANT))
                .thenThrow(new ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN, "Denied"));
        assertThrows(ResponseStatusException.class, () -> imageController.getPropertyImages(857L));

        // Uninvited staff cannot be assigned by owner
        MaintenanceRequestService maintenanceService = new MaintenanceRequestService(
                maintenanceRepository, null, userRepository, null, null, invitationRepository
        );
        Property prop = new Property();
        prop.setId(857L);
        User owner1955 = new User();
        owner1955.setId(1955L);
        prop.setOwner(owner1955);

        com.example.rental_management.property.entity.Unit unit = new com.example.rental_management.property.entity.Unit();
        unit.setId(10L);
        unit.setProperty(prop);

        MaintenanceRequest req = new MaintenanceRequest();
        req.setId(99L);
        req.setStatus("OPEN");
        req.setUnit(unit);

        User uninvitedStaff = new User();
        uninvitedStaff.setId(777L);
        uninvitedStaff.setEmail("otherstaff@nivara.test");
        uninvitedStaff.setRole(Role.MAINTENANCE_STAFF);
        uninvitedStaff.setRoles(EnumSet.of(Role.MAINTENANCE_STAFF));

        when(maintenanceRepository.findByIdAndUnitPropertyOwnerId(99L, 1955L)).thenReturn(Optional.of(req));
        when(userRepository.findById(777L)).thenReturn(Optional.of(uninvitedStaff));
        when(invitationRepository.findByEmailIgnoreCaseAndRoleAndUsedAtIsNotNull("otherstaff@nivara.test", Role.MAINTENANCE_STAFF))
                .thenReturn(List.of());

        assertThrows(AccessDeniedException.class, () ->
                maintenanceService.assignRequest(99L, 777L, 1955L, Role.OWNER));

        // UserController rejects non-staff directory lookup
        UserController userController = new UserController(userRepository, invitationRepository, propertyRepository, propertyManagerRepository);
        authenticateAs(1955L, Role.OWNER);
        assertThrows(ResponseStatusException.class, () -> userController.listByRole("TENANT"));
        assertThrows(ResponseStatusException.class, () -> userController.listByRole("ADMIN"));

        // ADMIN is denied access to unpublished property image metadata
        Property unpublished = new Property();
        unpublished.setId(858L);
        unpublished.setPublished(false);
        User ownerUser = new User();
        ownerUser.setId(1955L);
        unpublished.setOwner(ownerUser);
        when(propertyRepository.findById(858L)).thenReturn(Optional.of(unpublished));

        PropertyImageServiceImpl realImageService = new PropertyImageServiceImpl(
                mock(com.example.rental_management.property.repository.PropertyImageRepository.class),
                propertyRepository,
                propertyManagerRepository,
                System.getProperty("java.io.tmpdir")
        );
        ResponseStatusException adminEx = assertThrows(ResponseStatusException.class, () ->
                realImageService.getImagesForPropertyAuthorized(858L, 9001L, Role.ADMIN));
        assertThat(adminEx.getStatusCode().value()).isEqualTo(403);
    }
}
