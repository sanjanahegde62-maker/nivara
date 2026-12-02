package com.example.rental_management.report.service;

import com.example.rental_management.application.entity.Application;
import com.example.rental_management.application.repository.ApplicationRepository;
import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.billing.entity.ChargeStatus;
import com.example.rental_management.billing.entity.Payment;
import com.example.rental_management.billing.entity.RentCharge;
import com.example.rental_management.billing.exception.BillingAccessDeniedException;
import com.example.rental_management.billing.repository.PaymentRepository;
import com.example.rental_management.billing.repository.RentChargeRepository;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.maintenance.entity.MaintenanceRequest;
import com.example.rental_management.maintenance.repository.MaintenanceRepository;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.PropertyManager;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.report.dto.*;
import com.example.rental_management.report.repository.ReportRepository;
import com.example.rental_management.user.entity.Role;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Reporting service for both legacy endpoints and the interactive dashboard.
 *
 * Enforces role-based row-level authorization across:
 *   - OWNER: Only properties, units, leases, finances and maintenance owned by user
 *   - MANAGER: Only properties, units, leases, finances and maintenance assigned to manager
 *   - TENANT: Only properties, units, leases, payments and maintenance belonging to tenant
 *   - MAINTENANCE_STAFF: Only maintenance requests assigned to staff; financials/leases are restricted
 */
@Service
public class ReportService {

    private final ReportRepository reportRepository;
    private final PropertyManagerRepository propertyManagerRepository;
    private final PropertyRepository propertyRepository;
    private final UnitRepository unitRepository;
    private final LeaseRepository leaseRepository;
    private final ApplicationRepository applicationRepository;
    private final PaymentRepository paymentRepository;
    private final RentChargeRepository rentChargeRepository;
    private final MaintenanceRepository maintenanceRepository;

    public ReportService(
            ReportRepository reportRepository,
            PropertyManagerRepository propertyManagerRepository,
            PropertyRepository propertyRepository,
            UnitRepository unitRepository,
            LeaseRepository leaseRepository,
            ApplicationRepository applicationRepository,
            PaymentRepository paymentRepository,
            RentChargeRepository rentChargeRepository,
            MaintenanceRepository maintenanceRepository) {
        this.reportRepository = reportRepository;
        this.propertyManagerRepository = propertyManagerRepository;
        this.propertyRepository = propertyRepository;
        this.unitRepository = unitRepository;
        this.leaseRepository = leaseRepository;
        this.applicationRepository = applicationRepository;
        this.paymentRepository = paymentRepository;
        this.rentChargeRepository = rentChargeRepository;
        this.maintenanceRepository = maintenanceRepository;
    }

    // ── LEGACY ENDPOINTS (kept for contract and existing integration tests) ──

    @Transactional(readOnly = true)
    public List<IncomeReportRow> getIncomeReport(LocalDate from, LocalDate to) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        String fromStr = from != null ? from.toString() : null;
        String toStr = to != null ? to.toString() : null;

        List<Object[]> rows = switch (role) {
            case OWNER -> reportRepository.incomeByOwner(userId, fromStr, toStr);
            case MANAGER -> reportRepository.incomeByManager(userId, fromStr, toStr);
            default -> throw new BillingAccessDeniedException(
                    "role " + role + " is not permitted to access income reports");
        };

        return rows.stream().map(r -> toIncomeRow(r, from, to)).toList();
    }

    @Transactional(readOnly = true)
    public List<ExpenseReportRow> getExpenseReport(LocalDate from, LocalDate to) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        String fromStr = from != null ? from.toString() : null;
        String toStr = to != null ? to.toString() : null;

        List<Object[]> rows = switch (role) {
            case OWNER -> reportRepository.expensesByOwner(userId, fromStr, toStr);
            case MANAGER -> reportRepository.expensesByManager(userId, fromStr, toStr);
            default -> throw new BillingAccessDeniedException(
                    "role " + role + " is not permitted to access expense reports");
        };

        return rows.stream().map(r -> toExpenseRow(r, from, to)).toList();
    }

    // ── DASHBOARD OVERVIEW (Four Report Categories) ─────────────────────────

    @Transactional(readOnly = true)
    public ReportsDashboardOverviewResponse getDashboardOverview(LocalDate from, LocalDate to) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        PropertyOverviewSummary propSummary = calculatePropertySummary(userId, role);
        IncomeOverviewSummary incomeSummary = calculateIncomeSummary(userId, role, from, to);
        LeaseOverviewSummary leaseSummary = calculateLeaseSummary(userId, role, from, to);
        MaintenanceOverviewSummary maintSummary = calculateMaintenanceSummary(userId, role, from, to);

        return new ReportsDashboardOverviewResponse(
                role.name(),
                from,
                to,
                propSummary,
                incomeSummary,
                leaseSummary,
                maintSummary
        );
    }

    // ── CATEGORY A: PROPERTY OVERVIEW & DETAIL ──────────────────────────────

    @Transactional(readOnly = true)
    public PropertyReportDetailResponse getPropertyReportDetail() {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        PropertyOverviewSummary summary = calculatePropertySummary(userId, role);
        List<Property> properties = getAccessibleProperties(userId, role);

        List<PropertyReportItem> items = new ArrayList<>();
        for (Property p : properties) {
            List<Unit> units = unitRepository.findByPropertyId(p.getId());
            int total = units.size();
            int occupied = 0;
            int vacant = 0;
            BigDecimal minRent = null;
            BigDecimal maxRent = null;

            for (Unit u : units) {
                String s = u.getStatus() != null ? u.getStatus().toUpperCase() : "";
                if ("OCCUPIED".equals(s)) occupied++;
                else if ("AVAILABLE".equals(s) || "VACANT".equals(s)) vacant++;

                if (u.getMonthlyRent() != null) {
                    if (minRent == null || u.getMonthlyRent().compareTo(minRent) < 0) minRent = u.getMonthlyRent();
                    if (maxRent == null || u.getMonthlyRent().compareTo(maxRent) > 0) maxRent = u.getMonthlyRent();
                }
            }

            double rate = total > 0
                    ? Math.round(((double) occupied / total) * 1000.0) / 10.0
                    : 0.0;

            items.add(new PropertyReportItem(
                    p.getId(),
                    p.getName(),
                    p.getAddress(),
                    p.getPropertyType(),
                    total,
                    occupied,
                    vacant,
                    rate,
                    minRent,
                    maxRent
            ));
        }

        return new PropertyReportDetailResponse(summary, items);
    }

    private PropertyOverviewSummary calculatePropertySummary(Long userId, Role role) {
        List<Property> properties = getAccessibleProperties(userId, role);
        int totalProps = properties.size();
        int totalUnits = 0;
        int occupied = 0;
        int vacant = 0;

        for (Property p : properties) {
            List<Unit> units = unitRepository.findByPropertyId(p.getId());
            totalUnits += units.size();
            for (Unit u : units) {
                String s = u.getStatus() != null ? u.getStatus().toUpperCase() : "";
                if ("OCCUPIED".equals(s)) occupied++;
                else if ("AVAILABLE".equals(s) || "VACANT".equals(s)) vacant++;
            }
        }

        double rate = totalUnits > 0
                ? Math.round(((double) occupied / totalUnits) * 1000.0) / 10.0
                : 0.0;

        return new PropertyOverviewSummary(totalProps, totalUnits, occupied, vacant, rate);
    }

    private List<Property> getAccessibleProperties(Long userId, Role role) {
        return switch (role) {
            case OWNER -> propertyRepository.findByOwnerId(userId);
            case MANAGER -> propertyManagerRepository.findByManagerId(userId).stream()
                    .map(PropertyManager::getProperty)
                    .toList();
            case TENANT -> leaseRepository.findByTenantId(userId).stream()
                    .map(l -> l.getUnit().getProperty())
                    .distinct()
                    .toList();
            case MAINTENANCE_STAFF -> maintenanceRepository.findByAssignedStaffId(userId).stream()
                    .map(m -> m.getUnit().getProperty())
                    .distinct()
                    .toList();
            case ADMIN -> Collections.emptyList();
        };
    }

    // ── CATEGORY B: INCOME & PAYMENTS ───────────────────────────────────────

    @Transactional(readOnly = true)
    public IncomeReportDetailResponse getIncomeReportDetail(LocalDate from, LocalDate to) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        if (role == Role.MAINTENANCE_STAFF) {
            return new IncomeReportDetailResponse(
                    IncomeOverviewSummary.restricted(),
                    Collections.emptyList(),
                    Collections.emptyList(),
                    Collections.emptyList()
            );
        }

        IncomeOverviewSummary summary = calculateIncomeSummary(userId, role, from, to);

        // 1. Property-level breakdown
        String fromStr = from != null ? from.toString() : null;
        String toStr = to != null ? to.toString() : null;

        List<Object[]> incomeRows = switch (role) {
            case OWNER -> reportRepository.incomeByOwner(userId, fromStr, toStr);
            case MANAGER -> reportRepository.incomeByManager(userId, fromStr, toStr);
            case TENANT -> reportRepository.incomeByTenant(userId, fromStr, toStr);
            default -> Collections.emptyList();
        };

        List<Object[]> expenseRows = switch (role) {
            case OWNER -> reportRepository.expensesByOwner(userId, fromStr, toStr);
            case MANAGER -> reportRepository.expensesByManager(userId, fromStr, toStr);
            case TENANT -> reportRepository.expensesByTenant(userId, fromStr, toStr);
            default -> Collections.emptyList();
        };

        Map<Long, BigDecimal> lateFeeMap = expenseRows.stream().collect(
                Collectors.toMap(
                        r -> ((Number) r[0]).longValue(),
                        r -> toBigDecimal(r[3]),
                        (v1, v2) -> v1
                )
        );

        List<PropertyIncomeItem> propertyBreakdown = incomeRows.stream().map(r -> {
            Long propId = ((Number) r[0]).longValue();
            String name = (String) r[1];
            String addr = (String) r[2];
            BigDecimal income = toBigDecimal(r[3]);
            long count = ((Number) r[4]).longValue();
            BigDecimal lateFee = lateFeeMap.getOrDefault(propId, BigDecimal.ZERO);
            return new PropertyIncomeItem(propId, name, addr, income, count, lateFee);
        }).toList();

        // 2. Recent Payments List
        List<Payment> rawPayments = switch (role) {
            case OWNER -> paymentRepository.findCompletedByOwner(userId);
            case MANAGER -> paymentRepository.findCompletedByManager(userId);
            case TENANT -> paymentRepository.findCompletedByTenant(userId);
            default -> Collections.emptyList();
        };

        List<PaymentReportItem> recentPayments = rawPayments.stream()
                .filter(p -> (from == null || !p.getPaymentDate().isBefore(from))
                        && (to == null || !p.getPaymentDate().isAfter(to)))
                .map(p -> new PaymentReportItem(
                        p.getId(),
                        p.getPaymentDate(),
                        p.getAmount(),
                        p.getPaymentMethod(),
                        p.getStatus().name(),
                        p.getReference(),
                        p.getRentCharge().getLease().getUnit().getProperty().getName(),
                        p.getRentCharge().getLease().getUnit().getUnitNumber(),
                        p.getRentCharge().getLease().getTenant().getName()
                ))
                .toList();

        // 3. Outstanding / Overdue Charges List
        List<RentCharge> rawCharges = switch (role) {
            case OWNER -> rentChargeRepository.findOutstandingByOwner(userId);
            case MANAGER -> rentChargeRepository.findOutstandingByManager(userId);
            case TENANT -> rentChargeRepository.findOutstandingByTenant(userId);
            default -> Collections.emptyList();
        };

        List<OutstandingChargeItem> outstandingCharges = rawCharges.stream()
                .filter(rc -> (from == null || !rc.getDueDate().isBefore(from))
                        && (to == null || !rc.getDueDate().isAfter(to)))
                .map(rc -> new OutstandingChargeItem(
                        rc.getId(),
                        rc.getBillingPeriod(),
                        rc.getDueDate(),
                        rc.getAmount(),
                        rc.getStatus().name(),
                        rc.getLease().getUnit().getProperty().getName(),
                        rc.getLease().getUnit().getUnitNumber(),
                        rc.getLease().getTenant().getName()
                ))
                .toList();

        return new IncomeReportDetailResponse(
                summary,
                propertyBreakdown,
                recentPayments,
                outstandingCharges
        );
    }

    private IncomeOverviewSummary calculateIncomeSummary(Long userId, Role role, LocalDate from, LocalDate to) {
        if (role == Role.MAINTENANCE_STAFF) {
            return IncomeOverviewSummary.restricted();
        }

        List<Payment> rawPayments = switch (role) {
            case OWNER -> paymentRepository.findCompletedByOwner(userId);
            case MANAGER -> paymentRepository.findCompletedByManager(userId);
            case TENANT -> paymentRepository.findCompletedByTenant(userId);
            default -> Collections.emptyList();
        };

        List<Payment> filteredPayments = rawPayments.stream()
                .filter(p -> (from == null || !p.getPaymentDate().isBefore(from))
                        && (to == null || !p.getPaymentDate().isAfter(to)))
                .toList();

        BigDecimal rentCollected = filteredPayments.stream()
                .map(Payment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long paymentCount = filteredPayments.size();

        List<RentCharge> rawCharges = switch (role) {
            case OWNER -> rentChargeRepository.findOutstandingByOwner(userId);
            case MANAGER -> rentChargeRepository.findOutstandingByManager(userId);
            case TENANT -> rentChargeRepository.findOutstandingByTenant(userId);
            default -> Collections.emptyList();
        };

        List<RentCharge> filteredCharges = rawCharges.stream()
                .filter(rc -> (from == null || !rc.getDueDate().isBefore(from))
                        && (to == null || !rc.getDueDate().isAfter(to)))
                .toList();

        BigDecimal outstandingRent = filteredCharges.stream()
                .map(RentCharge::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal overdueRent = filteredCharges.stream()
                .filter(rc -> rc.getStatus() == ChargeStatus.OVERDUE)
                .map(RentCharge::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        String fromStr = from != null ? from.toString() : null;
        String toStr = to != null ? to.toString() : null;

        List<Object[]> expenseRows = switch (role) {
            case OWNER -> reportRepository.expensesByOwner(userId, fromStr, toStr);
            case MANAGER -> reportRepository.expensesByManager(userId, fromStr, toStr);
            case TENANT -> reportRepository.expensesByTenant(userId, fromStr, toStr);
            default -> Collections.emptyList();
        };

        BigDecimal lateFeesAssessed = expenseRows.stream()
                .map(r -> toBigDecimal(r[3]))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalOwed = rentCollected.add(outstandingRent);
        double collectionRate = totalOwed.compareTo(BigDecimal.ZERO) > 0
                ? Math.round((rentCollected.doubleValue() / totalOwed.doubleValue()) * 1000.0) / 10.0
                : 100.0;

        return new IncomeOverviewSummary(
                rentCollected,
                outstandingRent,
                overdueRent,
                lateFeesAssessed,
                collectionRate,
                paymentCount,
                false
        );
    }

    // ── CATEGORY C: LEASE & TENANCY ─────────────────────────────────────────

    @Transactional(readOnly = true)
    public LeaseReportDetailResponse getLeaseReportDetail(LocalDate from, LocalDate to) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        if (role == Role.MAINTENANCE_STAFF) {
            return new LeaseReportDetailResponse(
                    LeaseOverviewSummary.restricted(),
                    Collections.emptyList(),
                    Collections.emptyList()
            );
        }

        LeaseOverviewSummary summary = calculateLeaseSummary(userId, role, from, to);
        List<Lease> leases = getAccessibleLeases(userId, role);
        List<Application> applications = getAccessibleApplications(userId, role);

        LocalDate today = LocalDate.now();

        List<LeaseReportItem> leaseItems = leases.stream()
                .filter(l -> (from == null || !l.getStartDate().isBefore(from))
                        && (to == null || !l.getStartDate().isAfter(to)))
                .map(l -> {
                    Long daysRemaining = null;
                    if ("ACTIVE".equalsIgnoreCase(l.getStatus()) && l.getEndDate() != null) {
                        daysRemaining = ChronoUnit.DAYS.between(today, l.getEndDate());
                    }
                    return new LeaseReportItem(
                            l.getId(),
                            l.getUnit().getProperty().getName(),
                            l.getUnit().getUnitNumber(),
                            l.getTenant().getName(),
                            l.getTenant().getEmail(),
                            l.getStartDate(),
                            l.getEndDate(),
                            l.getMonthlyRent(),
                            l.getStatus(),
                            daysRemaining
                    );
                })
                .toList();

        List<ApplicationReportItem> appItems = applications.stream()
                .filter(a -> (from == null || !a.getAppliedAt().toLocalDate().isBefore(from))
                        && (to == null || !a.getAppliedAt().toLocalDate().isAfter(to)))
                .map(a -> new ApplicationReportItem(
                        a.getId(),
                        a.getUnit().getProperty().getName(),
                        a.getUnit().getUnitNumber(),
                        a.getTenant().getName(),
                        a.getAppliedAt(),
                        a.getStatus()
                ))
                .toList();

        return new LeaseReportDetailResponse(summary, leaseItems, appItems);
    }

    private LeaseOverviewSummary calculateLeaseSummary(Long userId, Role role, LocalDate from, LocalDate to) {
        if (role == Role.MAINTENANCE_STAFF) {
            return LeaseOverviewSummary.restricted();
        }

        List<Lease> leases = getAccessibleLeases(userId, role);
        List<Application> applications = getAccessibleApplications(userId, role);

        LocalDate today = LocalDate.now();
        LocalDate thirtyDaysOut = today.plusDays(30);

        int active = (int) leases.stream()
                .filter(l -> "ACTIVE".equalsIgnoreCase(l.getStatus()))
                .count();

        int expiringSoon = (int) leases.stream()
                .filter(l -> "ACTIVE".equalsIgnoreCase(l.getStatus())
                        && l.getEndDate() != null
                        && !l.getEndDate().isBefore(today)
                        && !l.getEndDate().isAfter(thirtyDaysOut))
                .count();

        int expired = (int) leases.stream()
                .filter(l -> "EXPIRED".equalsIgnoreCase(l.getStatus())
                        || "TERMINATED".equalsIgnoreCase(l.getStatus()))
                .count();

        int pendingApps = (int) applications.stream()
                .filter(a -> "PENDING".equalsIgnoreCase(a.getStatus()))
                .count();

        return new LeaseOverviewSummary(active, expiringSoon, expired, pendingApps, false);
    }

    private List<Lease> getAccessibleLeases(Long userId, Role role) {
        return switch (role) {
            case OWNER -> leaseRepository.findByPropertyOwnerId(userId);
            case MANAGER -> leaseRepository.findByManagerId(userId);
            case TENANT -> leaseRepository.findByTenantId(userId);
            case ADMIN, MAINTENANCE_STAFF -> Collections.emptyList();
        };
    }

    private List<Application> getAccessibleApplications(Long userId, Role role) {
        return switch (role) {
            case OWNER -> applicationRepository.findByUnitPropertyOwnerId(userId);
            case MANAGER -> applicationRepository.findByManagerId(userId);
            case TENANT -> applicationRepository.findByTenantId(userId);
            case ADMIN, MAINTENANCE_STAFF -> Collections.emptyList();
        };
    }

    // ── CATEGORY D: MAINTENANCE INSIGHTS ────────────────────────────────────

    @Transactional(readOnly = true)
    public MaintenanceReportDetailResponse getMaintenanceReportDetail(LocalDate from, LocalDate to) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        MaintenanceOverviewSummary summary = calculateMaintenanceSummary(userId, role, from, to);
        List<MaintenanceRequest> requests = getAccessibleMaintenanceRequests(userId, role);

        List<MaintenanceReportItem> items = requests.stream()
                .filter(r -> (from == null || !r.getCreatedAt().toLocalDate().isBefore(from))
                        && (to == null || !r.getCreatedAt().toLocalDate().isAfter(to)))
                .map(r -> {
                    Double resHours = null;
                    if (r.getResolvedAt() != null && r.getCreatedAt() != null) {
                        double minutes = Duration.between(r.getCreatedAt(), r.getResolvedAt()).toMinutes();
                        resHours = Math.round((minutes / 60.0) * 10.0) / 10.0;
                    }
                    String staffName = r.getAssignedStaff() != null ? r.getAssignedStaff().getName() : null;

                    return new MaintenanceReportItem(
                            r.getId(),
                            r.getUnit().getProperty().getName(),
                            r.getUnit().getUnitNumber(),
                            r.getTenant().getName(),
                            r.getDescription(),
                            r.getPriority(),
                            r.getStatus(),
                            r.isSlaBreached(),
                            r.getDueAt(),
                            staffName,
                            r.getCreatedAt(),
                            r.getResolvedAt(),
                            resHours
                    );
                })
                .toList();

        return new MaintenanceReportDetailResponse(summary, items);
    }

    private MaintenanceOverviewSummary calculateMaintenanceSummary(Long userId, Role role, LocalDate from, LocalDate to) {
        List<MaintenanceRequest> requests = getAccessibleMaintenanceRequests(userId, role);
        LocalDateTime now = LocalDateTime.now();

        int open = 0;
        int awaiting = 0;
        int slaBreached = 0;
        List<MaintenanceRequest> resolvedList = new ArrayList<>();

        for (MaintenanceRequest r : requests) {
            String s = r.getStatus() != null ? r.getStatus().toUpperCase() : "";
            boolean isResolvedOrClosed = "RESOLVED".equals(s) || "CLOSED".equals(s);

            if ("OPEN".equals(s) || "ASSIGNED".equals(s) || "IN_PROGRESS".equals(s)) {
                open++;
            }
            if ("OPEN".equals(s)) {
                awaiting++;
            }
            if (isResolvedOrClosed) {
                if (r.getResolvedAt() != null) {
                    LocalDate resDate = r.getResolvedAt().toLocalDate();
                    if ((from == null || !resDate.isBefore(from)) && (to == null || !resDate.isAfter(to))) {
                        resolvedList.add(r);
                    }
                } else {
                    resolvedList.add(r);
                }
            }

            if (r.isSlaBreached() || (r.getDueAt() != null && r.getDueAt().isBefore(now) && !isResolvedOrClosed)) {
                slaBreached++;
            }
        }

        Double avgResolutionTimeHours = null;
        if (!resolvedList.isEmpty()) {
            double totalHours = 0;
            int countWithBoth = 0;
            for (MaintenanceRequest r : resolvedList) {
                if (r.getResolvedAt() != null && r.getCreatedAt() != null) {
                    totalHours += Duration.between(r.getCreatedAt(), r.getResolvedAt()).toMinutes() / 60.0;
                    countWithBoth++;
                }
            }
            if (countWithBoth > 0) {
                avgResolutionTimeHours = Math.round((totalHours / countWithBoth) * 10.0) / 10.0;
            }
        }

        return new MaintenanceOverviewSummary(
                open,
                awaiting,
                resolvedList.size(),
                slaBreached,
                avgResolutionTimeHours
        );
    }

    private List<MaintenanceRequest> getAccessibleMaintenanceRequests(Long userId, Role role) {
        return switch (role) {
            case OWNER -> maintenanceRepository.findByUnitPropertyOwnerId(userId);
            case MANAGER -> maintenanceRepository.findByManagerId(userId);
            case TENANT -> maintenanceRepository.findByTenantId(userId);
            case MAINTENANCE_STAFF -> maintenanceRepository.findByAssignedStaffId(userId);
            case ADMIN -> Collections.emptyList();
        };
    }

    // ── Mappers ───────────────────────────────────────────────────────────────

    private IncomeReportRow toIncomeRow(Object[] r, LocalDate from, LocalDate to) {
        return new IncomeReportRow(
                ((Number) r[0]).longValue(),
                (String) r[1],
                (String) r[2],
                from,
                to,
                toBigDecimal(r[3]),
                ((Number) r[4]).longValue()
        );
    }

    private ExpenseReportRow toExpenseRow(Object[] r, LocalDate from, LocalDate to) {
        return new ExpenseReportRow(
                ((Number) r[0]).longValue(),
                (String) r[1],
                (String) r[2],
                from,
                to,
                toBigDecimal(r[3]),
                ((Number) r[4]).longValue()
        );
    }

    private BigDecimal toBigDecimal(Object value) {
        if (value instanceof BigDecimal bd) return bd;
        if (value instanceof Number n) return new BigDecimal(n.toString());
        return BigDecimal.ZERO;
    }
}
