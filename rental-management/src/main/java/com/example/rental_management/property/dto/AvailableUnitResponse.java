package com.example.rental_management.property.dto;

import com.example.rental_management.property.entity.Unit;

import java.math.BigDecimal;

/**
 * Read-only projection of an AVAILABLE unit, including property context, cover photograph,
 * and property location / map access.
 * Returned by GET /units/available for tenant unit browsing.
 */
public record AvailableUnitResponse(
        Long unitId,
        String unitNumber,
        String unitType,
        BigDecimal monthlyRent,
        Long propertyId,
        String propertyName,
        String propertyAddress,
        String propertyCoverImageUrl,
        Double latitude,
        Double longitude,
        String propertyMapUrl
) {
    public AvailableUnitResponse(
            Long unitId,
            String unitNumber,
            String unitType,
            BigDecimal monthlyRent,
            Long propertyId,
            String propertyName,
            String propertyAddress,
            String propertyCoverImageUrl
    ) {
        this(unitId, unitNumber, unitType, monthlyRent, propertyId, propertyName, propertyAddress, propertyCoverImageUrl, null, null, null);
    }

    public AvailableUnitResponse(
            Long unitId,
            String unitNumber,
            String unitType,
            BigDecimal monthlyRent,
            Long propertyId,
            String propertyName,
            String propertyAddress
    ) {
        this(unitId, unitNumber, unitType, monthlyRent, propertyId, propertyName, propertyAddress, null, null, null, null);
    }

    public static AvailableUnitResponse from(Unit unit) {
        return from(unit, null);
    }

    public static AvailableUnitResponse from(Unit unit, String propertyCoverImageUrl) {
        var property = unit.getProperty();
        String mapUrl = property.getMapFileName() != null ? "/properties/" + property.getId() + "/map-file" : null;
        return new AvailableUnitResponse(
                unit.getId(),
                unit.getUnitNumber(),
                unit.getUnitType(),
                unit.getMonthlyRent(),
                property.getId(),
                property.getName(),
                property.getAddress(),
                propertyCoverImageUrl,
                property.getLatitude(),
                property.getLongitude(),
                mapUrl
        );
    }
}
