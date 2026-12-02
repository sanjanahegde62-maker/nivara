package com.example.rental_management.maintenance.service;

import com.example.rental_management.application.repository.ApplicationRepository;
import com.example.rental_management.invitation.entity.StaffInvitation;
import com.example.rental_management.invitation.repository.StaffInvitationRepository;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.maintenance.dto.MaintenanceResponse;
import com.example.rental_management.maintenance.entity.MaintenanceRequest;
import com.example.rental_management.maintenance.repository.MaintenanceRepository;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class MaintenanceRequestService {

    private final MaintenanceRepository maintenanceRepository;
    private final UnitRepository unitRepository;
    private final UserRepository userRepository;
    private final LeaseRepository leaseRepository;
    private final ApplicationRepository applicationRepository;
    private final StaffInvitationRepository staffInvitationRepository;

    public MaintenanceRequestService(
            MaintenanceRepository maintenanceRepository,
            UnitRepository unitRepository,
            UserRepository userRepository,
            LeaseRepository leaseRepository,
            ApplicationRepository applicationRepository) {
        this(maintenanceRepository, unitRepository, userRepository, leaseRepository, applicationRepository, null);
    }

    @Autowired
    public MaintenanceRequestService(
            MaintenanceRepository maintenanceRepository,
            UnitRepository unitRepository,
            UserRepository userRepository,
            LeaseRepository leaseRepository,
            ApplicationRepository applicationRepository,
            StaffInvitationRepository staffInvitationRepository) {
        this.maintenanceRepository = maintenanceRepository;
        this.unitRepository = unitRepository;
        this.userRepository = userRepository;
        this.leaseRepository = leaseRepository;
        this.applicationRepository = applicationRepository;
        this.staffInvitationRepository = staffInvitationRepository;
    }

    /**
     * SLA deadlines by priority (hours from now).
     * URGENT: 4 h, HIGH: 24 h, MEDIUM: 72 h, LOW: 168 h (7 days).
     */
    private LocalDateTime slaDeadlineFor(String priority) {
        return switch (priority.toUpperCase()) {
            case "URGENT" -> LocalDateTime.now().plusHours(4);
            case "HIGH" -> LocalDateTime.now().plusHours(24);
            case "MEDIUM" -> LocalDateTime.now().plusHours(72);
            default -> LocalDateTime.now().plusHours(168); // LOW
        };
    }

    @Transactional
    public MaintenanceResponse createRequest(
            Long unitId, Long tenantId, String description, String priority) {

        Unit unit = unitRepository.findById(unitId)
                .orElseThrow(() -> new IllegalStateException("unit not found"));

        User tenant = userRepository.findById(tenantId)
                .orElseThrow(() -> new IllegalStateException("tenant not found"));

        if (tenant.getRole() != Role.TENANT && !tenant.getRoles().contains(Role.TENANT)) {
            throw new AccessDeniedException("Only tenants can create maintenance requests");
        }

        boolean hasActiveLease = leaseRepository
                .findByTenantIdAndUnitIdAndStatus(tenantId, unitId, "ACTIVE")
                .isPresent();
        boolean hasApprovedApp = applicationRepository
                .findByTenantId(tenantId)
                .stream()
                .anyMatch(a -> a.getUnit().getId().equals(unitId) && "APPROVED".equalsIgnoreCase(a.getStatus()));

        if (!hasActiveLease && !hasApprovedApp) {
            throw new IllegalStateException(
                    "tenant does not have an active lease or approved application for this unit");
        }

        String normalisedPriority = priority.toUpperCase();

        MaintenanceRequest request = new MaintenanceRequest();
        request.setUnit(unit);
        request.setTenant(tenant);
        request.setDescription(description);
        request.setPriority(normalisedPriority);
        request.setStatus("OPEN");
        request.setDueAt(slaDeadlineFor(normalisedPriority));

        return toResponse(maintenanceRepository.save(request));
    }

    @Transactional(readOnly = true)
    public MaintenanceResponse getRequest(Long requestId, Long userId, Role role) {
        return toResponse(getAuthorizedRequest(requestId, userId, role));
    }

    @Transactional(readOnly = true)
    public List<MaintenanceResponse> getRequests(Long userId, Role role) {
        List<MaintenanceRequest> requests = switch (role) {
            case TENANT -> maintenanceRepository.findByTenantId(userId);
            case OWNER -> maintenanceRepository.findByUnitPropertyOwnerId(userId);
            case MANAGER -> maintenanceRepository.findByManagerId(userId);
            case MAINTENANCE_STAFF -> getRequestsForMaintenanceStaff(userId);
            case ADMIN -> List.of();
        };
        return requests.stream().map(this::toResponse).toList();
    }

    private List<MaintenanceRequest> getRequestsForMaintenanceStaff(Long staffId) {
        Map<Long, MaintenanceRequest> byId = new LinkedHashMap<>();
        for (MaintenanceRequest mr : maintenanceRepository.findByAssignedStaffId(staffId)) {
            byId.put(mr.getId(), mr);
        }

        if (staffInvitationRepository != null) {
            userRepository.findById(staffId).ifPresent(staff -> {
                if (staff.getEmail() != null && !staff.getEmail().isBlank()) {
                    List<Long> invitedPropertyIds = staffInvitationRepository
                            .findByEmailIgnoreCaseAndRoleAndUsedAtIsNotNull(staff.getEmail(), Role.MAINTENANCE_STAFF)
                            .stream()
                            .map(StaffInvitation::getProperty)
                            .filter(p -> p != null)
                            .map(p -> p.getId())
                            .distinct()
                            .toList();
                    if (!invitedPropertyIds.isEmpty()) {
                        for (MaintenanceRequest openReq : maintenanceRepository
                                .findOpenByPropertyIds(invitedPropertyIds)) {
                            byId.putIfAbsent(openReq.getId(), openReq);
                        }
                    }
                }
            });
        }

        return new ArrayList<>(byId.values());
    }

    @Transactional
    public MaintenanceResponse assignRequest(
            Long requestId, Long staffId, Long userId, Role role) {

        if (role != Role.OWNER && role != Role.MANAGER) {
            throw new AccessDeniedException(
                    "only owner or manager can assign maintenance requests");
        }

        MaintenanceRequest request;
        if (role == Role.OWNER) {
            request = maintenanceRepository
                    .findByIdAndUnitPropertyOwnerId(requestId, userId)
                    .orElseThrow(() -> new IllegalStateException("maintenance request not found"));
        } else {
            request = maintenanceRepository
                    .findByIdAndManagerId(requestId, userId)
                    .orElseThrow(() -> new IllegalStateException("maintenance request not found"));
        }

        if (!"OPEN".equals(request.getStatus()) && !"ASSIGNED".equals(request.getStatus())) {
            throw new IllegalStateException(
                    "can only assign a request that is currently OPEN or ASSIGNED");
        }

        User staff = userRepository.findById(staffId)
                .orElseThrow(() -> new IllegalStateException("maintenance staff not found"));

        if (staff.getRole() != Role.MAINTENANCE_STAFF && !staff.getRoles().contains(Role.MAINTENANCE_STAFF)) {
            throw new IllegalStateException("selected user is not a maintenance staff member");
        }

        if (staffInvitationRepository != null) {
            Long propertyId = request.getUnit().getProperty().getId();
            Long propertyOwnerId = request.getUnit().getProperty().getOwner().getId();
            String staffEmail = staff.getEmail() != null ? staff.getEmail().trim().toLowerCase() : "";
            boolean invited = staffInvitationRepository
                    .findByEmailIgnoreCaseAndRoleAndUsedAtIsNotNull(staffEmail, Role.MAINTENANCE_STAFF)
                    .stream()
                    .anyMatch(inv -> inv.getInvitedBy() != null
                            && inv.getInvitedBy().getId().equals(propertyOwnerId)
                            && (inv.getProperty() == null || inv.getProperty().getId().equals(propertyId)));
            if (!invited) {
                throw new AccessDeniedException("selected maintenance staff is not authorized for this property");
            }
        }

        request.setAssignedStaff(staff);
        request.setStatus("ASSIGNED");

        return toResponse(maintenanceRepository.save(request));
    }

    @Transactional
    public MaintenanceResponse updateStatus(
            Long requestId, String newStatus, Long userId, Role role) {

        MaintenanceRequest request = getAuthorizedRequest(requestId, userId, role);

        String currentStatus = request.getStatus();
        boolean validTransition = switch (currentStatus) {
            case "OPEN" -> "ASSIGNED".equals(newStatus);
            case "ASSIGNED" -> "IN_PROGRESS".equals(newStatus);
            case "IN_PROGRESS" -> "RESOLVED".equals(newStatus);
            case "RESOLVED" -> "CLOSED".equals(newStatus);
            default -> false; // CLOSED is terminal
        };

        if (!validTransition) {
            throw new IllegalStateException(
                    "invalid status transition from " + currentStatus + " to " + newStatus);
        }

        if ("ASSIGNED".equals(newStatus) && role != Role.OWNER && role != Role.MANAGER) {
            throw new AccessDeniedException("only owner or manager can assign a maintenance request");
        }

        if ("IN_PROGRESS".equals(newStatus) || "RESOLVED".equals(newStatus)) {
            if (role != Role.MAINTENANCE_STAFF) {
                throw new AccessDeniedException(
                        "only maintenance staff can update this status");
            }
        }
        if ("CLOSED".equals(newStatus)) {
            if (role != Role.OWNER && role != Role.MANAGER) {
                throw new AccessDeniedException(
                        "only owner or manager can close a request");
            }
        }

        request.setStatus(newStatus);

        // Audit timestamps for terminal/significant transitions
        if ("RESOLVED".equals(newStatus)) {
            request.setResolvedAt(LocalDateTime.now());
        }
        if ("CLOSED".equals(newStatus)) {
            request.setClosedAt(LocalDateTime.now());
        }

        return toResponse(maintenanceRepository.save(request));
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private MaintenanceResponse toResponse(MaintenanceRequest r) {
        return new MaintenanceResponse(
                r.getId(),
                r.getUnit().getId(),
                r.getUnit().getUnitNumber(),
                r.getUnit().getProperty().getId(),
                r.getUnit().getProperty().getName(),
                r.getTenant().getId(),
                r.getTenant().getName(),
                r.getAssignedStaff() != null ? r.getAssignedStaff().getId() : null,
                r.getAssignedStaff() != null ? r.getAssignedStaff().getName() : null,
                r.getDescription(),
                r.getPriority(),
                r.getStatus(),
                r.getDueAt(),
                r.isSlaBreached(),
                r.getResolvedAt(),
                r.getClosedAt(),
                r.getCreatedAt(),
                r.getUpdatedAt());
    }

    private MaintenanceRequest getAuthorizedRequest(
            Long requestId, Long userId, Role role) {
        return switch (role) {
            case TENANT -> maintenanceRepository
                    .findByIdAndTenantId(requestId, userId)
                    .orElseThrow(() -> new IllegalStateException("maintenance request not found"));
            case OWNER -> maintenanceRepository
                    .findByIdAndUnitPropertyOwnerId(requestId, userId)
                    .orElseThrow(() -> new IllegalStateException("maintenance request not found"));
            case MANAGER -> maintenanceRepository
                    .findByIdAndManagerId(requestId, userId)
                    .orElseThrow(() -> new IllegalStateException("maintenance request not found"));
            case MAINTENANCE_STAFF -> findAuthorizedStaffRequest(requestId, userId);
            case ADMIN ->
                throw new AccessDeniedException("administrators do not manage individual maintenance tickets");
        };
    }

    private MaintenanceRequest findAuthorizedStaffRequest(Long requestId, Long staffId) {
        var assigned = maintenanceRepository.findByIdAndAssignedStaffId(requestId, staffId);
        if (assigned.isPresent()) {
            return assigned.get();
        }
        if (staffInvitationRepository != null) {
            User staff = userRepository.findById(staffId).orElse(null);
            if (staff != null && staff.getEmail() != null && !staff.getEmail().isBlank()) {
                List<Long> invitedPropertyIds = staffInvitationRepository
                        .findByEmailIgnoreCaseAndRoleAndUsedAtIsNotNull(staff.getEmail(), Role.MAINTENANCE_STAFF)
                        .stream()
                        .map(StaffInvitation::getProperty)
                        .filter(p -> p != null)
                        .map(p -> p.getId())
                        .distinct()
                        .toList();
                if (!invitedPropertyIds.isEmpty()) {
                    var openMatch = maintenanceRepository.findOpenByPropertyIds(invitedPropertyIds)
                            .stream()
                            .filter(mr -> mr.getId().equals(requestId))
                            .findFirst();
                    if (openMatch.isPresent()) {
                        return openMatch.get();
                    }
                }
            }
        }
        throw new IllegalStateException("maintenance request not found");
    }
}
