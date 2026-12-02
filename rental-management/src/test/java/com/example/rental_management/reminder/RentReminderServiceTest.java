package com.example.rental_management.reminder;

import com.example.rental_management.billing.entity.ChargeStatus;
import com.example.rental_management.billing.entity.RentCharge;
import com.example.rental_management.billing.repository.PaymentRepository;
import com.example.rental_management.billing.repository.RentChargeRepository;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.notification.entity.InAppNotification;
import com.example.rental_management.notification.repository.InAppNotificationRepository;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.reminder.dto.RentReminderConfigRequest;
import com.example.rental_management.reminder.dto.RentReminderConfigResponse;
import com.example.rental_management.reminder.entity.RentReminderConfig;
import com.example.rental_management.reminder.repository.RentReminderConfigRepository;
import com.example.rental_management.reminder.service.RentReminderService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RentReminderServiceTest {

    @Mock
    private RentReminderConfigRepository configRepository;

    @Mock
    private InAppNotificationRepository notificationRepository;

    @Mock
    private RentChargeRepository rentChargeRepository;

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private LeaseRepository leaseRepository;

    @Mock
    private PropertyManagerRepository propertyManagerRepository;

    @Mock
    private PropertyRepository propertyRepository;

    private RentReminderService reminderService;

    @BeforeEach
    void setUp() {
        reminderService = new RentReminderService(
                configRepository,
                notificationRepository,
                rentChargeRepository,
                paymentRepository,
                leaseRepository,
                propertyManagerRepository,
                propertyRepository
        );
    }

    private RentCharge createChargeWithDueDate(Long chargeId, Long leaseId, Long tenantId, LocalDate dueDate, BigDecimal amount) {
        User owner = new User();
        owner.setId(10L);

        Property property = new Property();
        property.setId(100L);
        property.setName("Green Heights");
        property.setOwner(owner);

        Unit unit = new Unit();
        unit.setId(200L);
        unit.setUnitNumber("3B");
        unit.setProperty(property);

        User tenant = new User();
        tenant.setId(tenantId);
        tenant.setName("Jane Doe");

        Lease lease = new Lease();
        lease.setId(leaseId);
        lease.setUnit(unit);
        lease.setTenant(tenant);
        lease.setStatus("ACTIVE");
        lease.setMonthlyRent(amount);

        RentCharge charge = new RentCharge();
        charge.setId(chargeId);
        charge.setLease(lease);
        charge.setDueDate(dueDate);
        charge.setAmount(amount);
        charge.setStatus(ChargeStatus.PENDING);

        return charge;
    }

    @Test
    @DisplayName("Leap year 2024: Due date March 1 triggers reminder 2 days before on Feb 28")
    void testLeapYearReminderCalculation() {
        LocalDate dueDate = LocalDate.of(2024, 3, 1);
        RentCharge charge = createChargeWithDueDate(1L, 10L, 50L, dueDate, new BigDecimal("25000.00"));

        when(rentChargeRepository.findUnpaidChargesForActiveLeases()).thenReturn(List.of(charge));
        when(configRepository.findByLeaseId(10L)).thenReturn(Optional.empty()); // default 2 days

        // 3 days before: Feb 27, 2024 -> Should NOT trigger
        LocalDate dayBeforeThreshold = LocalDate.of(2024, 2, 27);
        int createdBefore = reminderService.processDueReminders(dayBeforeThreshold);
        assertThat(createdBefore).isEqualTo(0);
        verify(notificationRepository, never()).save(any(InAppNotification.class));

        // 2 days before: Feb 28, 2024 in leap year -> SHOULD trigger!
        LocalDate reminderDay = LocalDate.of(2024, 2, 28);
        when(notificationRepository.existsByRecipientIdAndRentChargeIdAndNotificationType(50L, 1L, RentReminderService.NOTIFICATION_TYPE_RENT_DUE))
                .thenReturn(false);

        int createdOnDay = reminderService.processDueReminders(reminderDay);
        assertThat(createdOnDay).isEqualTo(1);

        ArgumentCaptor<InAppNotification> captor = ArgumentCaptor.forClass(InAppNotification.class);
        verify(notificationRepository).save(captor.capture());

        InAppNotification saved = captor.getValue();
        assertThat(saved.getRecipient().getId()).isEqualTo(50L);
        assertThat(saved.getTitle()).isEqualTo("Rent Due Reminder");
        assertThat(saved.getMessage()).contains("₹25000.00").contains("Green Heights").contains("Unit 3B").contains("2024-03-01");
        assertThat(saved.getActionUrl()).isEqualTo("/billing/10");
        assertThat(saved.isRead()).isFalse();
    }

    @Test
    @DisplayName("Non-leap year 2025: Due date March 1 triggers reminder on Feb 27")
    void testNonLeapYearReminderCalculation() {
        LocalDate dueDate = LocalDate.of(2025, 3, 1);
        RentCharge charge = createChargeWithDueDate(2L, 11L, 51L, dueDate, new BigDecimal("18000.00"));

        when(rentChargeRepository.findUnpaidChargesForActiveLeases()).thenReturn(List.of(charge));
        when(configRepository.findByLeaseId(11L)).thenReturn(Optional.empty());

        // In 2025, Feb has 28 days. 2 days before March 1 is Feb 27.
        LocalDate beforeDay = LocalDate.of(2025, 2, 26);
        assertThat(reminderService.processDueReminders(beforeDay)).isEqualTo(0);

        LocalDate triggerDay = LocalDate.of(2025, 2, 27);
        when(notificationRepository.existsByRecipientIdAndRentChargeIdAndNotificationType(51L, 2L, RentReminderService.NOTIFICATION_TYPE_RENT_DUE))
                .thenReturn(false);

        assertThat(reminderService.processDueReminders(triggerDay)).isEqualTo(1);
    }

    @Test
    @DisplayName("Year boundary: Due date Jan 1, 2025 triggers reminder on Dec 30, 2024")
    void testYearBoundaryReminderCalculation() {
        LocalDate dueDate = LocalDate.of(2025, 1, 1);
        RentCharge charge = createChargeWithDueDate(3L, 12L, 52L, dueDate, new BigDecimal("30000.00"));

        when(rentChargeRepository.findUnpaidChargesForActiveLeases()).thenReturn(List.of(charge));
        when(configRepository.findByLeaseId(12L)).thenReturn(Optional.empty());

        // Dec 30, 2024 is 2 days before Jan 1, 2025
        LocalDate triggerDay = LocalDate.of(2024, 12, 30);
        when(notificationRepository.existsByRecipientIdAndRentChargeIdAndNotificationType(52L, 3L, RentReminderService.NOTIFICATION_TYPE_RENT_DUE))
                .thenReturn(false);

        assertThat(reminderService.processDueReminders(triggerDay)).isEqualTo(1);
    }

    @Test
    @DisplayName("Idempotency: Never creates duplicate notification for the same charge")
    void testIdempotency() {
        LocalDate dueDate = LocalDate.of(2026, 11, 5);
        RentCharge charge = createChargeWithDueDate(4L, 13L, 53L, dueDate, new BigDecimal("15000.00"));

        when(rentChargeRepository.findUnpaidChargesForActiveLeases()).thenReturn(List.of(charge));
        when(configRepository.findByLeaseId(13L)).thenReturn(Optional.empty());

        // Already exists in notification table
        when(notificationRepository.existsByRecipientIdAndRentChargeIdAndNotificationType(53L, 4L, RentReminderService.NOTIFICATION_TYPE_RENT_DUE))
                .thenReturn(true);

        LocalDate triggerDay = LocalDate.of(2026, 11, 3);
        int created = reminderService.processDueReminders(triggerDay);

        assertThat(created).isEqualTo(0);
        verify(notificationRepository, never()).save(any(InAppNotification.class));
    }

    @Test
    @DisplayName("Custom configuration: Custom days before due and custom note")
    void testCustomReminderConfig() {
        LocalDate dueDate = LocalDate.of(2026, 11, 10);
        RentCharge charge = createChargeWithDueDate(5L, 14L, 54L, dueDate, new BigDecimal("22000.00"));

        RentReminderConfig customConfig = new RentReminderConfig();
        customConfig.setDaysBeforeDue(5); // 5 days lead time
        customConfig.setCustomMessage("Friendly notice: Kindly clear your November rent by the 10th.");
        customConfig.setActive(true);

        when(rentChargeRepository.findUnpaidChargesForActiveLeases()).thenReturn(List.of(charge));
        when(configRepository.findByLeaseId(14L)).thenReturn(Optional.of(customConfig));

        // 6 days before: Nov 4 -> should not trigger
        assertThat(reminderService.processDueReminders(LocalDate.of(2026, 11, 4))).isEqualTo(0);

        // 5 days before: Nov 5 -> should trigger with custom message
        when(notificationRepository.existsByRecipientIdAndRentChargeIdAndNotificationType(54L, 5L, RentReminderService.NOTIFICATION_TYPE_RENT_DUE))
                .thenReturn(false);

        int created = reminderService.processDueReminders(LocalDate.of(2026, 11, 5));
        assertThat(created).isEqualTo(1);

        ArgumentCaptor<InAppNotification> captor = ArgumentCaptor.forClass(InAppNotification.class);
        verify(notificationRepository).save(captor.capture());
        assertThat(captor.getValue().getMessage()).isEqualTo("Friendly notice: Kindly clear your November rent by the 10th.");
    }

    @Test
    @DisplayName("Inactive configuration: Does not send notification if disabled")
    void testDisabledReminderConfig() {
        LocalDate dueDate = LocalDate.of(2026, 11, 10);
        RentCharge charge = createChargeWithDueDate(6L, 15L, 55L, dueDate, new BigDecimal("20000.00"));

        RentReminderConfig disabledConfig = new RentReminderConfig();
        disabledConfig.setActive(false); // disabled

        when(rentChargeRepository.findUnpaidChargesForActiveLeases()).thenReturn(List.of(charge));
        when(configRepository.findByLeaseId(15L)).thenReturn(Optional.of(disabledConfig));

        int created = reminderService.processDueReminders(LocalDate.of(2026, 11, 8));
        assertThat(created).isEqualTo(0);
        verify(notificationRepository, never()).save(any());
    }

    @Test
    @DisplayName("Owner access: Owner cannot configure reminder for property they do not own")
    void testOwnerAccessControl() {
        Lease lease = new Lease();
        lease.setId(99L);
        Property property = new Property();
        property.setId(888L);
        Unit unit = new Unit();
        unit.setProperty(property);
        lease.setUnit(unit);

        when(leaseRepository.findById(99L)).thenReturn(Optional.of(lease));
        when(propertyRepository.findByIdAndOwnerId(888L, 777L)).thenReturn(Optional.empty()); // does not own

        RentReminderConfigRequest request = new RentReminderConfigRequest(99L, 2, "Note", true);

        assertThatThrownBy(() -> reminderService.saveConfig(request, 777L, Role.OWNER))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("You do not own this property");
    }
}
