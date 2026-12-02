package com.example.rental_management.notification;

import com.example.rental_management.notification.dto.InAppNotificationResponse;
import com.example.rental_management.notification.entity.InAppNotification;
import com.example.rental_management.notification.repository.InAppNotificationRepository;
import com.example.rental_management.notification.service.NotificationService;
import com.example.rental_management.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private InAppNotificationRepository notificationRepository;

    private NotificationService notificationService;

    @BeforeEach
    void setUp() {
        notificationService = new NotificationService(notificationRepository);
    }

    @Test
    @DisplayName("Lists notifications for current recipient ordered newest first")
    void testGetMyNotifications() {
        User recipient = new User();
        recipient.setId(100L);

        InAppNotification n1 = new InAppNotification();
        n1.setId(1L);
        n1.setRecipient(recipient);
        n1.setTitle("Reminder 1");
        n1.setMessage("Msg 1");
        n1.setNotificationType("RENT_DUE_REMINDER");
        n1.setRead(false);
        n1.setCreatedAt(LocalDateTime.now().minusHours(1));

        when(notificationRepository.findByRecipientIdOrderByCreatedAtDesc(100L))
                .thenReturn(List.of(n1));

        List<InAppNotificationResponse> result = notificationService.getMyNotifications(100L);
        assertThat(result).hasSize(1);
        assertThat(result.get(0).title()).isEqualTo("Reminder 1");
        assertThat(result.get(0).isRead()).isFalse();
    }

    @Test
    @DisplayName("Marks a single notification as read")
    void testMarkAsRead() {
        User recipient = new User();
        recipient.setId(100L);

        InAppNotification n = new InAppNotification();
        n.setId(5L);
        n.setRecipient(recipient);
        n.setTitle("Notice");
        n.setMessage("Notice content");
        n.setNotificationType("RENT_DUE_REMINDER");
        n.setRead(false);

        when(notificationRepository.findByIdAndRecipientId(5L, 100L)).thenReturn(Optional.of(n));
        when(notificationRepository.save(any(InAppNotification.class))).thenAnswer(inv -> inv.getArgument(0));

        InAppNotificationResponse res = notificationService.markAsRead(5L, 100L);
        assertThat(res.isRead()).isTrue();
        assertThat(res.readAt()).isNotNull();
    }

    @Test
    @DisplayName("Cannot mark notification belonging to someone else as read")
    void testCannotMarkOthersNotification() {
        when(notificationRepository.findByIdAndRecipientId(999L, 100L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> notificationService.markAsRead(999L, 100L))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Notification not found");
    }

    @Test
    @DisplayName("Marks all notifications as read for recipient")
    void testMarkAllAsRead() {
        when(notificationRepository.markAllAsReadForRecipient(eq(100L), any(LocalDateTime.class)))
                .thenReturn(3);

        int count = notificationService.markAllAsRead(100L);
        assertThat(count).isEqualTo(3);
    }
}
