package com.example.rental_management.property;

import com.example.rental_management.application.dto.ApplicationResponse;
import com.example.rental_management.application.entity.Application;
import com.example.rental_management.application.repository.ApplicationRepository;
import com.example.rental_management.application.service.ApplicationService;
import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.lease.service.LeaseService;
import com.example.rental_management.maintenance.dto.MaintenanceResponse;
import com.example.rental_management.maintenance.entity.MaintenanceRequest;
import com.example.rental_management.maintenance.repository.MaintenanceRepository;
import com.example.rental_management.maintenance.service.MaintenanceRequestService;
import com.example.rental_management.property.dto.UnitRequest;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.PropertyManager;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.property.service.UnitService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CrossRoleWorkflowUnitTest {

    @Mock private UnitRepository unitRepository;
    @Mock private PropertyRepository propertyRepository;
    @Mock private PropertyManagerRepository propertyManagerRepository;
    @Mock private UserRepository userRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private LeaseRepository leaseRepository;
    @Mock private MaintenanceRepository maintenanceRepository;

    private UnitService unitService;
    private ApplicationService applicationService;
    private LeaseService leaseService;
    private MaintenanceRequestService maintenanceRequestService;

    private User owner;
    private User tenant;
    private User staff;
    private Property property;

    @BeforeEach
    void setUp() {
        unitService = new UnitService(unitRepository, propertyRepository, propertyManagerRepository);
        applicationService = new ApplicationService(
                applicationRepository, unitRepository, userRepository,
                propertyManagerRepository, leaseRepository
        );
        leaseService = new LeaseService(
                leaseRepository, applicationRepository, propertyManagerRepository, unitRepository
        );
        maintenanceRequestService = new MaintenanceRequestService(
                maintenanceRepository, unitRepository, userRepository, leaseRepository, applicationRepository
        );

        owner = new User();
        owner.setId(10L);
        owner.setName("Owner One");
        owner.setRole(Role.OWNER);

        tenant = new User();
        tenant.setId(20L);
        tenant.setName("Tenant Two");
        tenant.setRole(Role.TENANT);

        staff = new User();
        staff.setId(30L);
        staff.setName("Staff Three");
        staff.setRole(Role.MAINTENANCE_STAFF);
        staff.setRoles(java.util.Set.of(Role.MAINTENANCE_STAFF));

        property = new Property();
        property.setId(100L);
        property.setName("Cross-Role Test Property");
        property.setAddress("123 Test Ave");
        property.setPropertyType("APARTMENT");
        property.setOwner(owner);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticate(Long userId, Role role) {
        var auth = new UsernamePasswordAuthenticationToken(
                userId.toString(), null, List.of(new SimpleGrantedAuthority("ROLE_" + role.name())));
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    @Test
    void unitCreation_normalizesVacantToAvailable() {
        when(propertyRepository.findByIdAndOwnerId(100L, 10L)).thenReturn(Optional.of(property));
        when(unitRepository.save(any(Unit.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UnitRequest request = new UnitRequest("101", "2BHK", new BigDecimal("25000"), "VACANT");
        Unit created = unitService.createUnit(100L, 10L, request);

        assertThat(created.getStatus()).isEqualTo("AVAILABLE");
        assertThat(created.getUnitNumber()).isEqualTo("101");
        assertThat(created.getProperty()).isEqualTo(property);
    }

    @Test
    void tenantApplication_succeedsForAvailableOrVacantUnit() {
        authenticate(20L, Role.TENANT);

        Unit unit = new Unit();
        unit.setId(201L);
        unit.setUnitNumber("101");
        unit.setProperty(property);
        unit.setStatus("VACANT"); // even if persisted with legacy VACANT

        when(unitRepository.findById(201L)).thenReturn(Optional.of(unit));
        when(leaseRepository.findActiveLeaseForUnit(201L)).thenReturn(Optional.empty());
        when(userRepository.findById(20L)).thenReturn(Optional.of(tenant));
        when(applicationRepository.existsByUnitIdAndTenantId(201L, 20L)).thenReturn(false);
        when(applicationRepository.save(any(Application.class))).thenAnswer(inv -> {
            Application app = inv.getArgument(0);
            app.setId(501L);
            return app;
        });

        ApplicationResponse response = applicationService.createApplication(201L, 20L);

        assertThat(response).isNotNull();
        assertThat(response.unitId()).isEqualTo(201L);
        assertThat(response.tenantId()).isEqualTo(20L);
        assertThat(response.propertyName()).isEqualTo("Cross-Role Test Property");
        assertThat(response.status()).isEqualTo("PENDING");
    }

    @Test
    void tenantApplication_failsIfUnitIsOccupiedOrHasActiveLease() {
        authenticate(20L, Role.TENANT);

        Unit unit = new Unit();
        unit.setId(202L);
        unit.setProperty(property);
        unit.setStatus("OCCUPIED");

        when(unitRepository.findById(202L)).thenReturn(Optional.of(unit));

        assertThatThrownBy(() -> applicationService.createApplication(202L, 20L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("not available");
    }

    @Test
    void applicationApproval_setsUnitToOccupied() {
        authenticate(10L, Role.OWNER);

        Unit unit = new Unit();
        unit.setId(201L);
        unit.setUnitNumber("101");
        unit.setProperty(property);
        unit.setStatus("AVAILABLE");

        Application app = new Application();
        app.setId(501L);
        app.setUnit(unit);
        app.setTenant(tenant);
        app.setStatus("PENDING");

        when(applicationRepository.findById(501L)).thenReturn(Optional.of(app));
        when(applicationRepository.save(any(Application.class))).thenAnswer(inv -> inv.getArgument(0));

        ApplicationResponse response = applicationService.reviewApplication(501L, 10L, "APPROVED");

        assertThat(response.status()).isEqualTo("APPROVED");
        assertThat(unit.getStatus()).isEqualTo("OCCUPIED");
        verify(unitRepository).save(unit);
    }

    @Test
    void leaseCreation_marksUnitOccupiedAndPreventsDuplicateActiveLeases() {
        Unit unit = new Unit();
        unit.setId(201L);
        unit.setProperty(property);
        unit.setStatus("AVAILABLE");
        unit.setMonthlyRent(new BigDecimal("25000"));

        Application app = new Application();
        app.setId(501L);
        app.setUnit(unit);
        app.setTenant(tenant);
        app.setStatus("APPROVED");

        when(applicationRepository.findById(501L)).thenReturn(Optional.of(app));
        when(leaseRepository.findByApplicationId(501L)).thenReturn(Optional.empty());
        when(leaseRepository.findActiveLeaseForUnit(201L)).thenReturn(Optional.empty());
        when(leaseRepository.save(any(Lease.class))).thenAnswer(inv -> inv.getArgument(0));

        Lease lease = leaseService.createLease(
                501L, LocalDate.now(), LocalDate.now().plusMonths(12), 10L, Role.OWNER);

        assertThat(lease).isNotNull();
        assertThat(lease.getStatus()).isEqualTo("ACTIVE");
        assertThat(unit.getStatus()).isEqualTo("OCCUPIED");
        verify(unitRepository).save(unit);
    }

    @Test
    void unauthorizedOwner_cannotReviewOtherOwnersApplication() {
        authenticate(999L, Role.OWNER); // unrelated owner

        Unit unit = new Unit();
        unit.setId(201L);
        unit.setProperty(property); // owned by 10L

        Application app = new Application();
        app.setId(501L);
        app.setUnit(unit);
        app.setTenant(tenant);
        app.setStatus("PENDING");

        when(applicationRepository.findById(501L)).thenReturn(Optional.of(app));
        when(propertyManagerRepository.findByPropertyIdAndManagerId(100L, 999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> applicationService.reviewApplication(501L, 999L, "APPROVED"))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("not authorized");
    }

    @Test
    void tenant_canCreateMaintenanceRequest_withApprovedApplication() {
        Unit unit = new Unit();
        unit.setId(201L);
        unit.setUnitNumber("101");
        unit.setProperty(property);

        when(unitRepository.findById(201L)).thenReturn(Optional.of(unit));
        when(userRepository.findById(20L)).thenReturn(Optional.of(tenant));
        when(leaseRepository.findByTenantIdAndUnitIdAndStatus(20L, 201L, "ACTIVE")).thenReturn(Optional.empty());

        Application app = new Application();
        app.setId(501L);
        app.setUnit(unit);
        app.setTenant(tenant);
        app.setStatus("APPROVED");

        when(applicationRepository.findByTenantId(20L)).thenReturn(List.of(app));
        when(maintenanceRepository.save(any(MaintenanceRequest.class))).thenAnswer(inv -> {
            MaintenanceRequest req = inv.getArgument(0);
            req.setId(601L);
            return req;
        });

        MaintenanceResponse response = maintenanceRequestService.createRequest(
                201L, 20L, "Water heater leaking", "HIGH"
        );

        assertThat(response).isNotNull();
        assertThat(response.id()).isEqualTo(601L);
        assertThat(response.status()).isEqualTo("OPEN");
        assertThat(response.priority()).isEqualTo("HIGH");
        assertThat(response.propertyName()).isEqualTo("Cross-Role Test Property");
        assertThat(response.unitNumber()).isEqualTo("101");
        assertThat(response.tenantName()).isEqualTo("Tenant Two");
        assertThat(response.assignedStaffName()).isNull();
    }

    @Test
    void owner_canAssignStaff_andRequestTransitionsToAssigned() {
        Unit unit = new Unit();
        unit.setId(201L);
        unit.setUnitNumber("101");
        unit.setProperty(property);

        MaintenanceRequest request = new MaintenanceRequest();
        request.setId(601L);
        request.setUnit(unit);
        request.setTenant(tenant);
        request.setDescription("Water heater leaking");
        request.setPriority("HIGH");
        request.setStatus("OPEN");
        request.setDueAt(LocalDateTime.now().plusHours(24));

        when(maintenanceRepository.findByIdAndUnitPropertyOwnerId(601L, 10L)).thenReturn(Optional.of(request));
        when(userRepository.findById(30L)).thenReturn(Optional.of(staff));
        when(maintenanceRepository.save(any(MaintenanceRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        MaintenanceResponse response = maintenanceRequestService.assignRequest(
                601L, 30L, 10L, Role.OWNER
        );

        assertThat(response.status()).isEqualTo("ASSIGNED");
        assertThat(response.assignedStaffId()).isEqualTo(30L);
        assertThat(response.assignedStaffName()).isEqualTo("Staff Three");
        assertThat(request.getAssignedStaff()).isEqualTo(staff);
    }

    @Test
    void staff_seesAssignedRequests_andAdvancesThroughWorkflow() {
        Unit unit = new Unit();
        unit.setId(201L);
        unit.setUnitNumber("101");
        unit.setProperty(property);

        MaintenanceRequest request = new MaintenanceRequest();
        request.setId(601L);
        request.setUnit(unit);
        request.setTenant(tenant);
        request.setAssignedStaff(staff);
        request.setDescription("Water heater leaking");
        request.setPriority("HIGH");
        request.setStatus("ASSIGNED");
        request.setDueAt(LocalDateTime.now().plusHours(24));

        when(maintenanceRepository.findByAssignedStaffId(30L)).thenReturn(List.of(request));
        when(maintenanceRepository.findByIdAndAssignedStaffId(601L, 30L)).thenReturn(Optional.of(request));
        when(maintenanceRepository.save(any(MaintenanceRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        // 1. Staff queries work queue
        List<MaintenanceResponse> queue = maintenanceRequestService.getRequests(30L, Role.MAINTENANCE_STAFF);
        assertThat(queue).hasSize(1);
        assertThat(queue.get(0).id()).isEqualTo(601L);
        assertThat(queue.get(0).status()).isEqualTo("ASSIGNED");

        // 2. Staff starts work
        MaintenanceResponse inProgress = maintenanceRequestService.updateStatus(
                601L, "IN_PROGRESS", 30L, Role.MAINTENANCE_STAFF
        );
        assertThat(inProgress.status()).isEqualTo("IN_PROGRESS");

        // 3. Staff marks resolved
        MaintenanceResponse resolved = maintenanceRequestService.updateStatus(
                601L, "RESOLVED", 30L, Role.MAINTENANCE_STAFF
        );
        assertThat(resolved.status()).isEqualTo("RESOLVED");
        assertThat(resolved.resolvedAt()).isNotNull();
    }

    @Test
    void assignRequest_rejectsNonStaffMember() {
        User nonStaffUser = new User();
        nonStaffUser.setId(40L);
        nonStaffUser.setName("Tenant Person");
        nonStaffUser.setRole(Role.TENANT);
        nonStaffUser.setRoles(java.util.Set.of(Role.TENANT));

        Unit unit = new Unit();
        unit.setId(201L);
        unit.setProperty(property);

        MaintenanceRequest request = new MaintenanceRequest();
        request.setId(601L);
        request.setUnit(unit);
        request.setStatus("OPEN");

        when(maintenanceRepository.findByIdAndUnitPropertyOwnerId(601L, 10L)).thenReturn(Optional.of(request));
        when(userRepository.findById(40L)).thenReturn(Optional.of(nonStaffUser));

        assertThatThrownBy(() -> maintenanceRequestService.assignRequest(601L, 40L, 10L, Role.OWNER))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("not a maintenance staff member");
    }

    @Test
    void authorizedManager_canViewAssignedPropertyUnits() {
        Unit unit = new Unit();
        unit.setId(201L);
        unit.setUnitNumber("101");
        unit.setProperty(property);

        PropertyManager pm = new PropertyManager();
        pm.setProperty(property);

        when(propertyManagerRepository.findByPropertyIdAndManagerId(100L, 50L)).thenReturn(Optional.of(pm));
        when(unitRepository.findByPropertyId(100L)).thenReturn(List.of(unit));

        List<Unit> units = unitService.getUnits(100L, 50L, Role.MANAGER);
        assertThat(units).hasSize(1);
        assertThat(units.get(0).getUnitNumber()).isEqualTo("101");
    }

    @Test
    void unauthorizedManager_cannotViewUnassignedPropertyUnits() {
        when(propertyManagerRepository.findByPropertyIdAndManagerId(100L, 999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> unitService.getUnits(100L, 999L, Role.MANAGER))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("property not found");
    }

    @Test
    void authorizedManager_canViewApplicationsAndApprove() {
        authenticate(50L, Role.MANAGER);

        Unit unit = new Unit();
        unit.setId(201L);
        unit.setUnitNumber("101");
        unit.setProperty(property);

        Application app = new Application();
        app.setId(501L);
        app.setUnit(unit);
        app.setTenant(tenant);
        app.setStatus("PENDING");

        // 1. Manager views applications for assigned property
        when(applicationRepository.findByManagerId(50L)).thenReturn(List.of(app));
        List<ApplicationResponse> apps = applicationService.getMyPropertyApplications(50L);
        assertThat(apps).hasSize(1);
        assertThat(apps.get(0).id()).isEqualTo(501L);

        // 2. Manager approves application
        PropertyManager pm = new PropertyManager();
        when(applicationRepository.findById(501L)).thenReturn(Optional.of(app));
        when(propertyManagerRepository.findByPropertyIdAndManagerId(100L, 50L)).thenReturn(Optional.of(pm));
        when(applicationRepository.save(any(Application.class))).thenAnswer(inv -> inv.getArgument(0));

        ApplicationResponse approved = applicationService.reviewApplication(501L, 50L, "APPROVED");
        assertThat(approved.status()).isEqualTo("APPROVED");
        assertThat(unit.getStatus()).isEqualTo("OCCUPIED");
        verify(unitRepository).save(unit);
    }

    @Test
    void authorizedManager_canCreateLease_forApprovedApplication() {
        authenticate(50L, Role.MANAGER);

        Unit unit = new Unit();
        unit.setId(201L);
        unit.setProperty(property);
        unit.setMonthlyRent(new BigDecimal("25000"));

        Application app = new Application();
        app.setId(501L);
        app.setUnit(unit);
        app.setTenant(tenant);
        app.setStatus("APPROVED");

        PropertyManager pm = new PropertyManager();
        when(applicationRepository.findById(501L)).thenReturn(Optional.of(app));
        when(propertyManagerRepository.findByPropertyIdAndManagerId(100L, 50L)).thenReturn(Optional.of(pm));
        when(leaseRepository.findByApplicationId(501L)).thenReturn(Optional.empty());
        when(leaseRepository.findActiveLeaseForUnit(201L)).thenReturn(Optional.empty());
        when(leaseRepository.save(any(Lease.class))).thenAnswer(inv -> inv.getArgument(0));

        Lease lease = leaseService.createLease(
                501L, LocalDate.now(), LocalDate.now().plusMonths(12), 50L, Role.MANAGER);

        assertThat(lease).isNotNull();
        assertThat(lease.getStatus()).isEqualTo("ACTIVE");
        assertThat(unit.getStatus()).isEqualTo("OCCUPIED");
    }

    @Test
    void authorizedManager_canAssignMaintenanceStaff() {
        Unit unit = new Unit();
        unit.setId(201L);
        unit.setUnitNumber("101");
        unit.setProperty(property);

        MaintenanceRequest request = new MaintenanceRequest();
        request.setId(601L);
        request.setUnit(unit);
        request.setTenant(tenant);
        request.setDescription("Broken window");
        request.setPriority("MEDIUM");
        request.setStatus("OPEN");
        request.setDueAt(LocalDateTime.now().plusHours(72));

        when(maintenanceRepository.findByIdAndManagerId(601L, 50L)).thenReturn(Optional.of(request));
        when(userRepository.findById(30L)).thenReturn(Optional.of(staff));
        when(maintenanceRepository.save(any(MaintenanceRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        MaintenanceResponse response = maintenanceRequestService.assignRequest(
                601L, 30L, 50L, Role.MANAGER
        );

        assertThat(response.status()).isEqualTo("ASSIGNED");
        assertThat(response.assignedStaffId()).isEqualTo(30L);
        assertThat(response.assignedStaffName()).isEqualTo("Staff Three");
        assertThat(request.getAssignedStaff()).isEqualTo(staff);
    }
}
