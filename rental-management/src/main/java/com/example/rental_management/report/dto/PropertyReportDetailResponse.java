package com.example.rental_management.report.dto;

import java.util.List;

public record PropertyReportDetailResponse(
        PropertyOverviewSummary summary,
        List<PropertyReportItem> properties
) {}
