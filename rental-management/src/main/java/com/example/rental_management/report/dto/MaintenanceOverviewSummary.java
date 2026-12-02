package com.example.rental_management.report.dto;

public record MaintenanceOverviewSummary(
        int openRequests,
        int awaitingAction,
        int resolvedRequests,
        int slaBreachedCount,
        Double avgResolutionTimeHours
) {}
