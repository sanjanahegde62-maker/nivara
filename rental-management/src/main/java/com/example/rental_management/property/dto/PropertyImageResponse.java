package com.example.rental_management.property.dto;

import com.example.rental_management.property.entity.PropertyImage;

public record PropertyImageResponse(
        Long id,
        Long propertyId,
        String fileName,
        String originalFileName,
        String contentType,
        Long fileSize,
        boolean isCover,
        int displayOrder,
        String url
) {
    public static PropertyImageResponse from(PropertyImage image) {
        String url = "/properties/images/" + image.getFileName();
        return new PropertyImageResponse(
                image.getId(),
                image.getProperty().getId(),
                image.getFileName(),
                image.getOriginalFileName(),
                image.getContentType(),
                image.getFileSize() != null ? image.getFileSize() : 0L,
                image.isCover(),
                image.getDisplayOrder(),
                url
        );
    }
}
