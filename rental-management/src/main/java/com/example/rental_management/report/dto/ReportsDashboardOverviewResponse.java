package com.example.rental_management.report.dto;

import java.time.LocalDate;

public record ReportsDashboardOverviewResponse(
        String userRole,
        LocalDate from,
        LocalDate to,
        PropertyOverviewSummary propertyOverview,
        IncomeOverviewSummary incomeOverview,
        LeaseOverviewSummary leaseOverview,
        MaintenanceOverviewSummary maintenanceOverview
) {}
