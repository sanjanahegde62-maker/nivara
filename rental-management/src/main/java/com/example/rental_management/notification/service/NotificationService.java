package com.example.rental_management.notification.service;

import com.example.rental_management.billing.entity.RentCharge;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.notification.dto.InAppNotificationResponse;
import com.example.rental_management.notification.entity.InAppNotification;
import com.example.rental_management.notification.repository.InAppNotificationRepository;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class NotificationService {

    private final InAppNotificationRepository notificationRepository;
    private final UserRepository userRepository;

    public NotificationService(InAppNotificationRepository notificationRepository) {
        this(notificationRepository, null);
    }

    @Autowired
    public NotificationService(
            InAppNotificationRepository notificationRepository,
            UserRepository userRepository
    ) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<InAppNotificationResponse> getMyNotifications(Long userId) {
        return notificationRepository.findByRecipientIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(InAppNotificationResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(Long userId) {
        return notificationRepository.countByRecipientIdAndReadFalse(userId);
    }

    @Transactional
    public InAppNotificationResponse markAsRead(Long notificationId, Long userId) {
        InAppNotification notification = notificationRepository.findByIdAndRecipientId(notificationId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found"));

        if (!notification.isRead()) {
            notification.setRead(true);
            notification.setReadAt(LocalDateTime.now());
            notification = notificationRepository.save(notification);
        }

        return InAppNotificationResponse.from(notification);
    }

    @Transactional
    public int markAllAsRead(Long userId) {
        return notificationRepository.markAllAsReadForRecipient(userId, LocalDateTime.now());
    }

    @Transactional
    public InAppNotification createRentReminderNotification(
            User recipient,
            RentCharge charge,
            Lease lease,
            String title,
            String message,
            String notificationType,
            String actionUrl) {

        if (charge != null && notificationRepository.existsByRecipientIdAndRentChargeIdAndNotificationType(
                recipient.getId(), charge.getId(), notificationType)) {
            // Already sent
            return null;
        }

        InAppNotification notification = new InAppNotification();
        notification.setRecipient(recipient);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setNotificationType(notificationType);
        notification.setRentCharge(charge);
        notification.setLease(lease);
        notification.setActionUrl(actionUrl);
        notification.setRead(false);
        notification.setCreatedAt(LocalDateTime.now());

        return notificationRepository.save(notification);
    }

    @Transactional
    public void broadcastNewPropertyNotification(Property property) {
        if (userRepository == null || property == null) {
            return;
        }
        List<User> recipients = userRepository.findAll();
        if (recipients.isEmpty()) {
            return;
        }

        Long ownerId = property.getOwner() != null ? property.getOwner().getId() : null;
        String typeLabel = property.getPropertyType() != null && !property.getPropertyType().isBlank()
                ? property.getPropertyType()
                : "Property";
        String address = property.getAddress() != null && !property.getAddress().isBlank()
                ? " at " + property.getAddress()
                : "";
        String title = "New property listed: " + property.getName();
        String message = property.getName() + " (" + typeLabel + ") has been added" + address + ".";
        LocalDateTime now = LocalDateTime.now();

        List<InAppNotification> batch = new ArrayList<>(recipients.size());
        for (User recipient : recipients) {
            InAppNotification notification = new InAppNotification();
            notification.setRecipient(recipient);
            notification.setTitle(title);
            notification.setMessage(message);
            notification.setNotificationType("NEW_PROPERTY");
            notification.setActionUrl(
                    ownerId != null && ownerId.equals(recipient.getId())
                            ? "/properties/" + property.getId()
                            : "/browse-units"
            );
            notification.setRead(false);
            notification.setCreatedAt(now);
            batch.add(notification);
        }

        notificationRepository.saveAll(batch);
    }
}
