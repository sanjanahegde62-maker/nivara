package com.example.rental_management.scheduler.job;

import com.example.rental_management.reminder.service.RentReminderService;
import com.example.rental_management.scheduler.service.ScheduledJobService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

/**
 * Scheduled job to scan active leases and send rent due reminders to tenants.
 *
 * Default schedule: 2 days before rent is due (or configured days).
 *
 * Idempotency:
 *   1. ScheduledJobService prevents re-running today if already logged SUCCESS.
 *   2. InAppNotificationRepository duplicate check prevents multiple notifications per charge.
 *   3. DB UNIQUE constraint on (recipient_id, rent_charge_id, notification_type) guarantees safety.
 */
@Component
public class RentReminderJob {

    private static final Logger log = LoggerFactory.getLogger(RentReminderJob.class);
    public static final String JOB_NAME = "RentReminderJob";

    private final RentReminderService rentReminderService;
    private final ScheduledJobService scheduledJobService;

    public RentReminderJob(
            RentReminderService rentReminderService,
            ScheduledJobService scheduledJobService) {
        this.rentReminderService = rentReminderService;
        this.scheduledJobService = scheduledJobService;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void onStartup() {
        execute();
    }

    @Transactional
    public int execute() {
        return scheduledJobService.runIfNotAlreadyRan(JOB_NAME, () -> {
            log.info("[{}] Processing upcoming rent reminders for today {}", JOB_NAME, LocalDate.now());
            return rentReminderService.processDueReminders(LocalDate.now());
        });
    }
}
