package com.example.rental_management.reminder;

import com.example.rental_management.reminder.service.RentReminderService;
import com.example.rental_management.scheduler.job.RentReminderJob;
import com.example.rental_management.scheduler.service.ScheduledJobService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.function.IntSupplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RentReminderJobTest {

    @Mock
    private RentReminderService rentReminderService;

    @Mock
    private ScheduledJobService scheduledJobService;

    @InjectMocks
    private RentReminderJob rentReminderJob;

    @Test
    @DisplayName("Executes rent reminder job delegating to ScheduledJobService for idempotency")
    void testExecuteJob() {
        when(scheduledJobService.runIfNotAlreadyRan(eq(RentReminderJob.JOB_NAME), any()))
                .thenAnswer(inv -> {
                    IntSupplier supplier = inv.getArgument(1);
                    return supplier.getAsInt();
                });

        when(rentReminderService.processDueReminders(any(LocalDate.class))).thenReturn(3);

        int result = rentReminderJob.execute();

        assertThat(result).isEqualTo(3);
        verify(rentReminderService).processDueReminders(LocalDate.now());
    }
}
