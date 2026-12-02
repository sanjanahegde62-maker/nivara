package com.example.rental_management.property.dto;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

/**
 * Detailed property view — returned by GET /properties/{id}.
 * Includes units, statistics, assigned managers, uploaded photos, and property map / coordinates.
 */
public record PropertyDetailResponse(
        Long id,
        String name,
        String address,
        String propertyType,
        String description,
        int totalUnits,
        int occupiedUnits,
        int vacantUnits,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        List<UnitResponse> units,
        List<ManagerAssignmentResponse> managers,
        String coverImageUrl,
        List<PropertyImageResponse> images,
        Double latitude,
        Double longitude,
        String mapFileName,
        String mapOriginalFileName,
        String mapContentType,
        Long mapFileSize,
        String mapUrl,
        Boolean isPublished
) {
    public PropertyDetailResponse(
            Long id,
            String name,
            String address,
            String propertyType,
            String description,
            int totalUnits,
            int occupiedUnits,
            int vacantUnits,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            List<UnitResponse> units,
            List<ManagerAssignmentResponse> managers,
            String coverImageUrl,
            List<PropertyImageResponse> images
    ) {
        this(id, name, address, propertyType, description, totalUnits, occupiedUnits, vacantUnits,
                createdAt, updatedAt, units, managers, coverImageUrl, images,
                null, null, null, null, null, null, null, true);
    }

    public PropertyDetailResponse(
            Long id,
            String name,
            String address,
            String propertyType,
            String description,
            int totalUnits,
            int occupiedUnits,
            int vacantUnits,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            List<UnitResponse> units,
            List<ManagerAssignmentResponse> managers
    ) {
        this(id, name, address, propertyType, description, totalUnits, occupiedUnits, vacantUnits,
                createdAt, updatedAt, units, managers, null, Collections.emptyList(),
                null, null, null, null, null, null, null, true);
    }
}
