package com.example.rental_management.reminder.service;

import com.example.rental_management.billing.entity.ChargeStatus;
import com.example.rental_management.billing.entity.RentCharge;
import com.example.rental_management.billing.repository.PaymentRepository;
import com.example.rental_management.billing.repository.RentChargeRepository;
import com.example.rental_management.billing.service.NewBillingService;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.notification.dto.InAppNotificationResponse;
import com.example.rental_management.notification.entity.InAppNotification;
import com.example.rental_management.notification.repository.InAppNotificationRepository;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.reminder.dto.RentReminderConfigRequest;
import com.example.rental_management.reminder.dto.RentReminderConfigResponse;
import com.example.rental_management.reminder.entity.RentReminderConfig;
import com.example.rental_management.reminder.repository.RentReminderConfigRepository;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

@Service
public class RentReminderService {

    private static final Logger log = LoggerFactory.getLogger(RentReminderService.class);
    public static final String NOTIFICATION_TYPE_RENT_DUE = "RENT_DUE_REMINDER";
    public static final String NOTIFICATION_TYPE_RENT_DUE_TODAY = "RENT_DUE_TODAY_REMINDER";
    public static final String NOTIFICATION_TYPE_RENT_OVERDUE = "RENT_OVERDUE_REMINDER";
    public static final int DEFAULT_DAYS_BEFORE_DUE = 2;

    private final RentReminderConfigRepository configRepository;
    private final InAppNotificationRepository notificationRepository;
    private final RentChargeRepository rentChargeRepository;
    private final PaymentRepository paymentRepository;
    private final LeaseRepository leaseRepository;
    private final PropertyManagerRepository propertyManagerRepository;

    private final PropertyRepository propertyRepository;
    private final NewBillingService newBillingService;

    public RentReminderService(
            RentReminderConfigRepository configRepository,
            InAppNotificationRepository notificationRepository,
            RentChargeRepository rentChargeRepository,
            PaymentRepository paymentRepository,
            LeaseRepository leaseRepository,
            PropertyManagerRepository propertyManagerRepository,
            PropertyRepository propertyRepository) {
        this(configRepository, notificationRepository, rentChargeRepository, paymentRepository,
                leaseRepository, propertyManagerRepository, propertyRepository, null);
    }

    @Autowired
    public RentReminderService(
            RentReminderConfigRepository configRepository,
            InAppNotificationRepository notificationRepository,
            RentChargeRepository rentChargeRepository,
            PaymentRepository paymentRepository,
            LeaseRepository leaseRepository,
            PropertyManagerRepository propertyManagerRepository,
            PropertyRepository propertyRepository,
            NewBillingService newBillingService) {
        this.configRepository = configRepository;
        this.notificationRepository = notificationRepository;
        this.rentChargeRepository = rentChargeRepository;
        this.paymentRepository = paymentRepository;
        this.leaseRepository = leaseRepository;
        this.propertyManagerRepository = propertyManagerRepository;
        this.propertyRepository = propertyRepository;
        this.newBillingService = newBillingService;
    }

    @Transactional
    public RentReminderConfigResponse saveConfig(RentReminderConfigRequest request, Long userId, Role role) {
        Lease lease = leaseRepository.findById(request.leaseId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Lease not found"));

        Property property = lease.getUnit().getProperty();
        verifyAccess(property.getId(), userId, role);

        RentReminderConfig config = configRepository.findByLeaseId(lease.getId())
                .orElseGet(() -> {
                    RentReminderConfig newConfig = new RentReminderConfig();
                    newConfig.setLease(lease);
                    newConfig.setProperty(property);
                    User creator = new User();
                    creator.setId(userId);
                    newConfig.setCreator(creator);
                    return newConfig;
                });

        if (request.daysBeforeDue() != null) {
            config.setDaysBeforeDue(request.daysBeforeDue());
        } else if (config.getId() == null) {
            config.setDaysBeforeDue(DEFAULT_DAYS_BEFORE_DUE);
        }

        config.setCustomMessage(request.customMessage());
        if (request.active() != null) {
            config.setActive(request.active());
        }

        RentReminderConfig saved = configRepository.save(config);
        return RentReminderConfigResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<RentReminderConfigResponse> getConfigsForUser(Long userId, Role role) {
        List<RentReminderConfig> configs;
        if (role == Role.OWNER) {
            configs = configRepository.findByOwnerId(userId);
        } else if (role == Role.MANAGER) {
            configs = configRepository.findByManagerId(userId);
        } else {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only owners and managers can view reminder configurations");
        }
        return configs.stream().map(RentReminderConfigResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public Optional<RentReminderConfigResponse> getConfigForLease(Long leaseId, Long userId, Role role) {
        Lease lease = leaseRepository.findById(leaseId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Lease not found"));

        verifyAccess(lease.getUnit().getProperty().getId(), userId, role);
        return configRepository.findByLeaseId(leaseId).map(RentReminderConfigResponse::from);
    }

    @Transactional(readOnly = true)
    public List<InAppNotificationResponse> getLeaseNotifications(Long leaseId, Long userId, Role role) {
        Lease lease = leaseRepository.findById(leaseId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Lease not found"));

        verifyAccess(lease.getUnit().getProperty().getId(), userId, role);
        return notificationRepository.findByLeaseIdOrderByCreatedAtDesc(leaseId)
                .stream()
                .map(InAppNotificationResponse::from)
                .toList();
    }

    @Transactional
    public int sendOverdueNoticeForLease(Long leaseId, Long userId, Role role) {
        Lease lease = leaseRepository.findById(leaseId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Lease not found"));

        verifyAccess(lease.getUnit().getProperty().getId(), userId, role);
        if (lease.getTenant() == null) {
            return 0;
        }

        LocalDate today = LocalDate.now();
        User tenant = lease.getTenant();
        String propertyName = lease.getUnit() != null && lease.getUnit().getProperty() != null
                ? lease.getUnit().getProperty().getName() : "property";
        String unitNum = lease.getUnit() != null ? lease.getUnit().getUnitNumber() : "";

        List<RentCharge> unpaidCharges = rentChargeRepository.findUnpaidChargesForActiveLeases()
                .stream()
                .filter(c -> c.getLease() != null && leaseId.equals(c.getLease().getId()))
                .toList();

        int createdCount = 0;
        for (RentCharge charge : unpaidCharges) {
            if (charge.getStatus() == ChargeStatus.PAID) {
                continue;
            }
            java.math.BigDecimal paid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
            java.math.BigDecimal outstanding = charge.getAmount().subtract(paid != null ? paid : java.math.BigDecimal.ZERO);
            if (outstanding.compareTo(java.math.BigDecimal.ZERO) <= 0) {
                continue;
            }

            boolean isOverdue = today.isAfter(charge.getDueDate()) || charge.getStatus() == ChargeStatus.OVERDUE;
            String notificationType = isOverdue ? NOTIFICATION_TYPE_RENT_OVERDUE : NOTIFICATION_TYPE_RENT_DUE;
            String title = isOverdue ? "Rent Overdue Notice" : "Rent Payment Reminder";
            String message = isOverdue
                    ? String.format("Overdue: ₹%s remaining for %s (Unit %s) was due on %s. Please pay as soon as possible.",
                            outstanding.toPlainString(), propertyName, unitNum, charge.getDueDate())
                    : String.format("Reminder: ₹%s remaining for %s (Unit %s) is due on %s.",
                            outstanding.toPlainString(), propertyName, unitNum, charge.getDueDate());

            boolean alreadySent = notificationRepository.existsByRecipientIdAndRentChargeIdAndNotificationType(
                    tenant.getId(), charge.getId(), notificationType);
            if (!alreadySent) {
                InAppNotification notification = new InAppNotification();
                notification.setRecipient(tenant);
                notification.setNotificationType(notificationType);
                notification.setRentCharge(charge);
                notification.setLease(lease);
                notification.setActionUrl("/billing/" + lease.getId());
                notification.setRead(false);
                notification.setCreatedAt(LocalDateTime.now());
                notification.setTitle(title);
                notification.setMessage(message);
                notificationRepository.save(notification);
                createdCount++;
            }
        }
        return createdCount;
    }

    /**
     * Core business logic: scans unpaid rent charges for active leases.
     * For each charge:
     * - Checks custom reminder config or defaults to 2 days before due date.
     * - If today >= (dueDate - daysBeforeDue), dispatches an in-app notification if not already sent.
     * - Guarantees idempotency via duplicate check and DB unique index.
     *
     * @param today Reference date for evaluation
     * @return Number of new notifications created
     */
    @Transactional
    public int processDueRemindersForActor(LocalDate today, Long userId, Role role) {
        if (role == Role.ADMIN) {
            return processDueReminders(today);
        }
        if (role != Role.OWNER && role != Role.MANAGER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only owners and managers can trigger reminder checks");
        }
        List<Long> allowedPropertyIds = role == Role.OWNER
                ? propertyRepository.findByOwnerId(userId).stream().map(Property::getId).toList()
                : propertyManagerRepository.findByManagerId(userId).stream()
                        .map(pm -> pm.getProperty().getId())
                        .toList();
        if (allowedPropertyIds.isEmpty()) {
            return 0;
        }
        return processDueRemindersFiltered(today, allowedPropertyIds);
    }

    @Transactional
    public int processDueReminders(LocalDate today) {
        return processDueRemindersFiltered(today, null);
    }

    private int processDueRemindersFiltered(LocalDate today, List<Long> allowedPropertyIds) {
        // Automatically ensure current-month rent charges exist for all active assigned leases
        // so every tenant receives their 2-day rent alarm even if no charge was manually generated yet.
        if (newBillingService != null) {
            YearMonth cycle = YearMonth.from(today);
            for (Lease activeLease : leaseRepository.findAll()) {
                if (allowedPropertyIds != null && (activeLease.getUnit() == null
                        || activeLease.getUnit().getProperty() == null
                        || !allowedPropertyIds.contains(activeLease.getUnit().getProperty().getId()))) {
                    continue;
                }
                if (activeLease.getTenant() != null && "ACTIVE".equalsIgnoreCase(activeLease.getStatus())) {
                    try {
                        newBillingService.ensureChargeForMonthInternal(activeLease, cycle);
                    } catch (Exception ex) {
                        log.warn("Could not ensure rent charge for lease {}: {}", activeLease.getId(), ex.getMessage());
                    }
                }
            }
        }

        List<RentCharge> charges = rentChargeRepository.findUnpaidChargesForActiveLeases();
        int createdCount = 0;

        for (RentCharge charge : charges) {
            Lease lease = charge.getLease();
            if (lease == null || lease.getTenant() == null || !"ACTIVE".equalsIgnoreCase(lease.getStatus())) {
                continue;
            }
            if (allowedPropertyIds != null && (lease.getUnit() == null
                    || lease.getUnit().getProperty() == null
                    || !allowedPropertyIds.contains(lease.getUnit().getProperty().getId()))) {
                continue;
            }
            if (charge.getStatus() == ChargeStatus.PAID) {
                continue;
            }

            // Always verify actual persisted outstanding balance before sending any reminder
            java.math.BigDecimal paid = paymentRepository.sumCompletedByRentChargeId(charge.getId());
            java.math.BigDecimal outstanding = charge.getAmount().subtract(paid != null ? paid : java.math.BigDecimal.ZERO);
            if (outstanding.compareTo(java.math.BigDecimal.ZERO) <= 0) {
                continue;
            }

            // Check if reminder config exists for this lease
            Optional<RentReminderConfig> configOpt = configRepository.findByLeaseId(lease.getId());
            if (configOpt.isPresent() && !configOpt.get().isActive()) {
                continue;
            }

            int daysBeforeDue = configOpt.map(RentReminderConfig::getDaysBeforeDue).orElse(DEFAULT_DAYS_BEFORE_DUE);
            LocalDate dueDate = charge.getDueDate();
            LocalDate reminderTargetDate = dueDate.minusDays(daysBeforeDue);

            String notificationType = null;
            String title = null;
            String defaultMessage = null;

            String propertyName = lease.getUnit() != null && lease.getUnit().getProperty() != null
                    ? lease.getUnit().getProperty().getName() : "property";
            String unitNum = lease.getUnit() != null ? lease.getUnit().getUnitNumber() : "";

            if (today.isAfter(dueDate)) {
                notificationType = NOTIFICATION_TYPE_RENT_OVERDUE;
                title = "Rent Overdue Notice";
                defaultMessage = String.format(
                        "Overdue: ₹%s remaining for %s (Unit %s) was due on %s. Please pay as soon as possible.",
                        outstanding.toPlainString(), propertyName, unitNum, dueDate);
            } else if (today.isEqual(dueDate)) {
                notificationType = NOTIFICATION_TYPE_RENT_DUE_TODAY;
                title = "Rent Due Today";
                defaultMessage = String.format(
                        "Due today: Rent of ₹%s for %s (Unit %s) is due today (%s).",
                        outstanding.toPlainString(), propertyName, unitNum, dueDate);
            } else if (!today.isBefore(reminderTargetDate)) {
                notificationType = NOTIFICATION_TYPE_RENT_DUE;
                title = "Rent Due Reminder";
                defaultMessage = String.format(
                        "Reminder: Rent of ₹%s for %s (Unit %s) is due on %s.",
                        outstanding.toPlainString(), propertyName, unitNum, dueDate);
            }

            if (notificationType == null) {
                continue;
            }

            User tenant = lease.getTenant();
            boolean alreadySent = notificationRepository.existsByRecipientIdAndRentChargeIdAndNotificationType(
                    tenant.getId(), charge.getId(), notificationType);

            if (!alreadySent) {
                InAppNotification notification = new InAppNotification();
                notification.setRecipient(tenant);
                notification.setNotificationType(notificationType);
                notification.setRentCharge(charge);
                notification.setLease(lease);
                notification.setActionUrl("/billing/" + lease.getId());
                notification.setRead(false);
                notification.setCreatedAt(LocalDateTime.now());
                notification.setTitle(title);

                String customMessage = configOpt.map(RentReminderConfig::getCustomMessage).orElse(null);
                if (customMessage != null && !customMessage.isBlank() && NOTIFICATION_TYPE_RENT_DUE.equals(notificationType)) {
                    notification.setMessage(customMessage);
                } else {
                    notification.setMessage(defaultMessage);
                }

                try {
                    notificationRepository.save(notification);
                    createdCount++;
                    log.info("Sent {} notification for charge {} (lease {}) to tenant {}",
                            notificationType, charge.getId(), lease.getId(), tenant.getId());
                } catch (Exception e) {
                    log.warn("Notification already created concurrently for charge {}: {}",
                            charge.getId(), e.getMessage());
                }
            }
        }

        return createdCount;
    }

    private void verifyAccess(Long propertyId, Long userId, Role role) {
        if (role == Role.OWNER) {
            boolean owns = propertyRepository.findByIdAndOwnerId(propertyId, userId).isPresent();
            if (!owns) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "You do not own this property");
            }
        } else if (role == Role.MANAGER) {
            boolean assigned = propertyManagerRepository.findByPropertyId(propertyId)
                    .stream()
                    .anyMatch(pm -> pm.getManager().getId().equals(userId));
            if (!assigned) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "You do not have management access to this property");
            }
        } else {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }
    }
}
