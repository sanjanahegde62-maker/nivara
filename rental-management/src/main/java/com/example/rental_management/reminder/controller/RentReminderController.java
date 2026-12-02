package com.example.rental_management.reminder.controller;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.notification.dto.InAppNotificationResponse;
import com.example.rental_management.reminder.dto.RentReminderConfigRequest;
import com.example.rental_management.reminder.dto.RentReminderConfigResponse;
import com.example.rental_management.reminder.service.RentReminderService;
import com.example.rental_management.user.entity.Role;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/reminders")
public class RentReminderController {

    private final RentReminderService reminderService;

    public RentReminderController(RentReminderService reminderService) {
        this.reminderService = reminderService;
    }

    @PostMapping("/configs")
    @ResponseStatus(HttpStatus.CREATED)
    public RentReminderConfigResponse saveConfig(@Valid @RequestBody RentReminderConfigRequest request) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        return reminderService.saveConfig(request, userId, role);
    }

    @GetMapping("/configs")
    public List<RentReminderConfigResponse> getConfigs() {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        return reminderService.getConfigsForUser(userId, role);
    }

    @GetMapping("/configs/{leaseId}")
    public RentReminderConfigResponse getConfigForLease(@PathVariable Long leaseId) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        return reminderService.getConfigForLease(leaseId, userId, role)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No reminder configuration found for this lease"));
    }

    /**
     * Manual or test trigger to evaluate upcoming rent due dates and generate notifications.
     */
    @PostMapping("/process")
    public Map<String, Object> triggerCheck() {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        if (role != Role.OWNER && role != Role.MANAGER && role != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only owners and managers can trigger reminder checks");
        }
        int count = reminderService.processDueRemindersForActor(LocalDate.now(), userId, role);
        return Map.of("processed", true, "notificationsCreated", count);
    }

    @GetMapping("/leases/{leaseId}/notifications")
    public List<InAppNotificationResponse> getLeaseNotifications(@PathVariable Long leaseId) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        return reminderService.getLeaseNotifications(leaseId, userId, role);
    }

    @PostMapping("/leases/{leaseId}/send-overdue")
    public Map<String, Object> sendOverdueNotice(@PathVariable Long leaseId) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        int count = reminderService.sendOverdueNoticeForLease(leaseId, userId, role);
        return Map.of("sent", true, "notificationsCreated", count);
    }
}
