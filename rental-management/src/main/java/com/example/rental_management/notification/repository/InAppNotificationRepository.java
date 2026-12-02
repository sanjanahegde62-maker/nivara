package com.example.rental_management.notification.repository;

import com.example.rental_management.notification.entity.InAppNotification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface InAppNotificationRepository extends JpaRepository<InAppNotification, Long> {

    List<InAppNotification> findByRecipientIdOrderByCreatedAtDesc(Long recipientId);

    List<InAppNotification> findByLeaseIdOrderByCreatedAtDesc(Long leaseId);

    long countByRecipientIdAndReadFalse(Long recipientId);

    boolean existsByRecipientIdAndRentChargeIdAndNotificationType(
            Long recipientId, Long rentChargeId, String notificationType);

    Optional<InAppNotification> findByIdAndRecipientId(Long id, Long recipientId);

    @Modifying
    @Query("""
        UPDATE InAppNotification n
        SET n.read = true, n.readAt = :now
        WHERE n.recipient.id = :recipientId AND n.read = false
    """)
    int markAllAsReadForRecipient(@Param("recipientId") Long recipientId, @Param("now") LocalDateTime now);
}
