package com.example.rental_management.lease.service;

import com.example.rental_management.application.entity.Application;
import com.example.rental_management.application.repository.ApplicationRepository;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.user.entity.Role;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Service
public class LeaseService {

    private final LeaseRepository leaseRepository;
    private final ApplicationRepository applicationRepository;
    private final PropertyManagerRepository propertyManagerRepository;
    private final UnitRepository unitRepository;

    public LeaseService(
            LeaseRepository leaseRepository,
            ApplicationRepository applicationRepository,
            PropertyManagerRepository propertyManagerRepository,
            UnitRepository unitRepository) {
        this.leaseRepository = leaseRepository;
        this.applicationRepository = applicationRepository;
        this.propertyManagerRepository = propertyManagerRepository;
        this.unitRepository = unitRepository;
    }

    @Transactional
    public Lease createLease(Long applicationId, LocalDate startDate, LocalDate endDate,
                             Long actorId, Role actorRole) {
        return createLease(applicationId, startDate, endDate, null, actorId, actorRole);
    }

    @Transactional
    public Lease createLease(Long applicationId, LocalDate startDate, LocalDate endDate,
                             Integer rentDueDay, Long actorId, Role actorRole) {
        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new IllegalStateException("application not found"));
        Long propertyId = application.getUnit().getProperty().getId();
        boolean mayCreateLease = switch (actorRole) {
            case OWNER -> actorId.equals(application.getUnit().getProperty().getOwner().getId());
            case MANAGER -> propertyManagerRepository.findByPropertyIdAndManagerId(propertyId, actorId).isPresent();
            default -> false;
        };
        if (!mayCreateLease) {
            throw new AccessDeniedException("Only the property owner or an assigned manager can create this lease");
        }
        if (!"APPROVED".equals(application.getStatus())) {
            throw new IllegalStateException("lease can be only created for an approved application");
        }
        if (leaseRepository.findByApplicationId(applicationId).isPresent()) {
            throw new IllegalStateException("lease already exists for this application");
        }

        // Date validation
        if (startDate == null || endDate == null) {
            throw new IllegalArgumentException("startDate and endDate are required");
        }
        if (!endDate.isAfter(startDate)) {
            throw new IllegalArgumentException("endDate must be after startDate");
        }

        // Overlap prevention: reject if another ACTIVE lease already exists for this unit
        Unit unit = application.getUnit();
        leaseRepository.findActiveLeaseForUnit(unit.getId()).ifPresent(existing -> {
            throw new IllegalStateException(
                    "unit already has an active lease (id=" + existing.getId() + ")");
        });

        if (rentDueDay != null && (rentDueDay < 1 || rentDueDay > 31)) {
            throw new IllegalArgumentException("rentDueDay must be between 1 and 31");
        }

        Lease lease = new Lease();
        lease.setApplication(application);
        lease.setTenant(application.getTenant());
        lease.setUnit(unit);
        lease.setStartDate(startDate);
        lease.setEndDate(endDate);
        lease.setMonthlyRent(unit.getMonthlyRent());
        lease.setRentDueDay(rentDueDay != null ? rentDueDay : startDate.getDayOfMonth());
        lease.setStatus("ACTIVE");

        unit.setStatus("OCCUPIED");
        unitRepository.save(unit);

        return leaseRepository.save(lease);
    }

    /**
     * Role-aware lease list for GET /leases.
     * TENANT → their leases; OWNER → property leases; MANAGER → assigned property leases.
     */
    @Transactional(readOnly = true)
    public List<Lease> getLeasesForCurrentUser(Long userId, Role role) {
        return switch (role) {
            case TENANT -> leaseRepository.findByTenantId(userId);
            case OWNER -> leaseRepository.findByPropertyOwnerId(userId);
            case MANAGER -> leaseRepository.findByManagerId(userId);
            case ADMIN, MAINTENANCE_STAFF -> throw new AccessDeniedException(
                    "administrators and maintenance staff do not have access to lease information");
        };
    }

    /** Backward-compat: TENANT shortcut. */
    @Transactional(readOnly = true)
    public List<Lease> getMyLeases(Long tenantId, Role role) {
        if (role != Role.TENANT) {
            throw new AccessDeniedException("only tenants can use the tenant lease view");
        }
        return leaseRepository.findByTenantId(tenantId);
    }

    /** Backward-compat: OWNER shortcut. */
    @Transactional(readOnly = true)
    public List<Lease> getPropertyLeases(Long ownerId, Role role) {
        if (role != Role.OWNER) {
            throw new AccessDeniedException("only owners can use the property lease view");
        }
        return leaseRepository.findByPropertyOwnerId(ownerId);
    }

    /**
     * Row-level lease fetch.
     * Verified against the calling user and role.
     */
    @Transactional(readOnly = true)
    public Lease getLeaseById(Long leaseId, Long userId, Role role) {
        Lease lease = leaseRepository.findById(leaseId)
                .orElseThrow(() -> new RuntimeException("lease not found"));

        boolean authorized = switch (role) {
            case TENANT -> lease.getTenant().getId().equals(userId);
            case OWNER -> lease.getUnit().getProperty().getOwner().getId().equals(userId);
            case MANAGER -> propertyManagerRepository
                    .findByPropertyIdAndManagerId(lease.getUnit().getProperty().getId(), userId)
                    .isPresent();
            case ADMIN, MAINTENANCE_STAFF -> false;
        };

        if (!authorized) {
            throw new RuntimeException("user not authorized to view this lease");
        }

        return lease;
    }

    /**
     * Update lease rent terms (rentDueDay and/or monthlyRent) for future billing periods.
     * Historical rent_charges are never altered.
     */
    @Transactional
    public Lease updateRentTerms(Long leaseId, Integer rentDueDay, BigDecimal monthlyRent,
                                 Long actorId, Role actorRole) {
        Lease lease = leaseRepository.findById(leaseId)
                .orElseThrow(() -> new RuntimeException("lease not found"));

        boolean authorized = switch (actorRole) {
            case OWNER -> lease.getUnit().getProperty().getOwner().getId().equals(actorId);
            case MANAGER -> propertyManagerRepository
                    .findByPropertyIdAndManagerId(lease.getUnit().getProperty().getId(), actorId)
                    .isPresent();
            default -> false;
        };
        if (!authorized) {
            throw new AccessDeniedException("Only the property owner or assigned manager can update lease rent terms");
        }

        if (rentDueDay != null) {
            if (rentDueDay < 1 || rentDueDay > 31) {
                throw new IllegalArgumentException("rentDueDay must be between 1 and 31");
            }
            lease.setRentDueDay(rentDueDay);
        }
        if (monthlyRent != null) {
            if (monthlyRent.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("monthlyRent must be greater than zero");
            }
            lease.setMonthlyRent(monthlyRent);
        }
        return leaseRepository.save(lease);
    }
}
