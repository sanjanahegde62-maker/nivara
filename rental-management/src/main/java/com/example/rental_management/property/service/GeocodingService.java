package com.example.rental_management.property.service;

import com.example.rental_management.property.dto.Coordinates;

import java.util.Optional;

/**
 * Service for resolving real physical addresses to geographic coordinates.
 */
public interface GeocodingService {

    /**
     * Resolves an address string into latitude/longitude coordinates.
     * Returns Optional.empty() if resolution fails or the address cannot be located.
     */
    Optional<Coordinates> geocodeAddress(String address);
}
