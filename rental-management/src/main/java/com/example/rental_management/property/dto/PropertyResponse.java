package com.example.rental_management.property.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

public record PropertyResponse(
        Long id,
        String name,
        String address,
        String propertyType,
        String description,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        String coverImageUrl,
        List<PropertyImageResponse> images,
        BigDecimal minRent,
        BigDecimal maxRent,
        Integer totalUnits,
        Integer availableUnits,
        Double latitude,
        Double longitude,
        String mapFileName,
        String mapOriginalFileName,
        String mapContentType,
        Long mapFileSize,
        String mapUrl,
        Boolean isPublished
) {
    public PropertyResponse(
            Long id,
            String name,
            String address,
            String propertyType,
            String description,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            String coverImageUrl,
            List<PropertyImageResponse> images,
            BigDecimal minRent,
            BigDecimal maxRent,
            Integer totalUnits,
            Integer availableUnits
    ) {
        this(id, name, address, propertyType, description, createdAt, updatedAt,
                coverImageUrl, images, minRent, maxRent, totalUnits, availableUnits,
                null, null, null, null, null, null, null, true);
    }

    public PropertyResponse(
            Long id,
            String name,
            String address,
            String propertyType,
            String description,
            LocalDateTime createdAt,
            LocalDateTime updatedAt
    ) {
        this(id, name, address, propertyType, description, createdAt, updatedAt,
                null, Collections.emptyList(), null, null, 0, 0,
                null, null, null, null, null, null, null, true);
    }
}
