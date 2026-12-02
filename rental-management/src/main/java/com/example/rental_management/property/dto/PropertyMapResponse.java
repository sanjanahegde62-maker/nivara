package com.example.rental_management.property.dto;

import java.time.LocalDateTime;

/**
 * Metadata response for an owner-uploaded property map or site layout document.
 */
public record PropertyMapResponse(
        Long propertyId,
        String fileName,
        String originalFileName,
        String contentType,
        Long fileSize,
        LocalDateTime uploadedAt,
        String url
) {}
