package com.example.rental_management.notification.controller;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.notification.dto.InAppNotificationResponse;
import com.example.rental_management.notification.service.NotificationService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public List<InAppNotificationResponse> getMyNotifications() {
        Long userId = SecurityUtil.getCurrentUserId();
        return notificationService.getMyNotifications(userId);
    }

    @GetMapping("/unread-count")
    public Map<String, Long> getUnreadCount() {
        Long userId = SecurityUtil.getCurrentUserId();
        long count = notificationService.getUnreadCount(userId);
        return Map.of("unreadCount", count);
    }

    @PatchMapping("/{id}/read")
    public InAppNotificationResponse markAsRead(@PathVariable Long id) {
        Long userId = SecurityUtil.getCurrentUserId();
        return notificationService.markAsRead(id, userId);
    }

    @PatchMapping("/read-all")
    public Map<String, Integer> markAllAsRead() {
        Long userId = SecurityUtil.getCurrentUserId();
        int updated = notificationService.markAllAsRead(userId);
        return Map.of("updatedCount", updated);
    }
}
