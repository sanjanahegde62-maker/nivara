package com.example.rental_management.report.dto;

import java.util.List;

public record MaintenanceReportDetailResponse(
        MaintenanceOverviewSummary summary,
        List<MaintenanceReportItem> requests
) {}
