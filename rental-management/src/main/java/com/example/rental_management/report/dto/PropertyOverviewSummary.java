package com.example.rental_management.report.dto;

public record PropertyOverviewSummary(
        int totalProperties,
        int totalUnits,
        int occupiedUnits,
        int vacantUnits,
        double occupancyRate
) {}
