package com.example.rental_management.onboarding.dto;

import com.example.rental_management.onboarding.entity.OwnerOnboardingRequest;
import java.time.LocalDateTime;

public record OwnerOnboardingResponse(
        Long id,
        Long userId,
        String name,
        String email,
        String phone,
        String businessName,
        Integer propertyCount,
        String status,
        Long reviewedById,
        String reviewedByName,
        LocalDateTime reviewedAt,
        LocalDateTime createdAt,
        String notes,
        String rejectionReason
) {
    public OwnerOnboardingResponse(
            Long id,
            String name,
            String email,
            String phone,
            String businessName,
            Integer propertyCount,
            String status,
            Long reviewedById,
            String reviewedByName,
            LocalDateTime reviewedAt,
            LocalDateTime createdAt,
            String notes
    ) {
        this(id, null, name, email, phone, businessName, propertyCount, status,
                reviewedById, reviewedByName, reviewedAt, createdAt, notes, null);
    }

    public static OwnerOnboardingResponse from(OwnerOnboardingRequest req) {
        return new OwnerOnboardingResponse(
                req.getId(),
                req.getUser() != null ? req.getUser().getId() : null,
                req.getName(),
                req.getEmail(),
                req.getPhone(),
                req.getBusinessName(),
                req.getPropertyCount(),
                req.getStatus(),
                req.getReviewedBy() != null ? req.getReviewedBy().getId() : null,
                req.getReviewedBy() != null ? req.getReviewedBy().getName() : null,
                req.getReviewedAt(),
                req.getCreatedAt(),
                req.getNotes(),
                req.getRejectionReason()
        );
    }
}
