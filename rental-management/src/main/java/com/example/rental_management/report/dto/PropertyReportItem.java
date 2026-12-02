package com.example.rental_management.report.dto;

import java.math.BigDecimal;

public record PropertyReportItem(
        Long propertyId,
        String name,
        String address,
        String propertyType,
        int totalUnits,
        int occupiedUnits,
        int vacantUnits,
        double occupancyRate,
        BigDecimal minRent,
        BigDecimal maxRent
) {}
