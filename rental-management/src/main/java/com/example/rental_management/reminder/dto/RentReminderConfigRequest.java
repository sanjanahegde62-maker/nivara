package com.example.rental_management.reminder.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record RentReminderConfigRequest(
        @NotNull(message = "Lease ID is required")
        Long leaseId,

        @Min(value = 1, message = "Days before due must be at least 1")
        @Max(value = 30, message = "Days before due cannot exceed 30")
        Integer daysBeforeDue,

        String customMessage,

        Boolean active
) {}
