package com.example.rental_management.property.dto;

/**
 * Geographic coordinates representation with validation.
 */
public record Coordinates(double latitude, double longitude) {
    public static boolean isValid(Double lat, Double lng) {
        return lat != null && lng != null
                && lat >= -90.0 && lat <= 90.0
                && lng >= -180.0 && lng <= 180.0;
    }
}
