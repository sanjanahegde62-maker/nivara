package com.example.rental_management.report.dto;

import java.util.List;

public record LeaseReportDetailResponse(
        LeaseOverviewSummary summary,
        List<LeaseReportItem> leases,
        List<ApplicationReportItem> applications
) {}
