package com.example.rental_management.property.dto;

public record PropertyRequest(
        String name,
        String address,
        String propertyType,
        String description,
        Double latitude,
        Double longitude,
        Boolean isPublished
) {
    public PropertyRequest(String name, String address, String propertyType, String description) {
        this(name, address, propertyType, description, null, null, null);
    }

    public PropertyRequest(String name, String address, String propertyType, String description, Double latitude, Double longitude) {
        this(name, address, propertyType, description, latitude, longitude, null);
    }
}
