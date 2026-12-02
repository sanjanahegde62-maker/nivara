package com.example.rental_management.property.service;

import com.example.rental_management.notification.service.NotificationService;
import com.example.rental_management.property.dto.Coordinates;
import com.example.rental_management.property.dto.PropertyRequest;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.user.entity.Role;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

@Service
public class PropertyService {

    private final PropertyRepository propertyRepository;
    private final PropertyManagerRepository propertyManagerRepository;
    private final GeocodingService geocodingService;
    private final NotificationService notificationService;

    public PropertyService(
            PropertyRepository propertyRepository,
            PropertyManagerRepository propertyManagerRepository,
            GeocodingService geocodingService
    ) {
        this(propertyRepository, propertyManagerRepository, geocodingService, null);
    }

    @Autowired
    public PropertyService(
            PropertyRepository propertyRepository,
            PropertyManagerRepository propertyManagerRepository,
            GeocodingService geocodingService,
            NotificationService notificationService
    ) {
        this.propertyRepository = propertyRepository;
        this.propertyManagerRepository = propertyManagerRepository;
        this.geocodingService = geocodingService;
        this.notificationService = notificationService;
    }

    public List<Property> getMyProperties(Long ownerId) {
        return propertyRepository.findByOwnerId(ownerId);
    }

    public Property getMyProperty(Long propertyId, Long ownerId) {
        return propertyRepository
                .findByIdAndOwnerId(propertyId, ownerId)
                .orElseThrow(() -> new RuntimeException("property not found"));
    }

    public Property createProperty(Property property) {
        return createProperty(property, null, null);
    }

    public Property createProperty(Property property, Double requestedLat, Double requestedLng) {
        if (Coordinates.isValid(requestedLat, requestedLng)) {
            property.setLatitude(requestedLat);
            property.setLongitude(requestedLng);
        } else if (property.getAddress() != null && !property.getAddress().isBlank()) {
            geocodingService.geocodeAddress(property.getAddress())
                    .ifPresent(coords -> {
                        property.setLatitude(coords.latitude());
                        property.setLongitude(coords.longitude());
                    });
        }
        Property saved = propertyRepository.save(property);
        if (notificationService != null && saved.isPublished()) {
            notificationService.broadcastNewPropertyNotification(saved);
        }
        return saved;
    }

    public Property updateProperty(Long propertyId, Long ownerId, PropertyRequest request) {
        Property property = propertyRepository.findByIdAndOwnerId(propertyId, ownerId)
                .orElseThrow(() -> new RuntimeException("property not found"));
        property.setName(request.name());

        boolean addressChanged = property.getAddress() == null
                || !property.getAddress().trim().equalsIgnoreCase(request.address().trim());

        property.setAddress(request.address());
        property.setPropertyType(request.propertyType());
        property.setDescription(request.description());
        if (request.isPublished() != null) {
            property.setPublished(request.isPublished());
        }

        if (Coordinates.isValid(request.latitude(), request.longitude())) {
            property.setLatitude(request.latitude());
            property.setLongitude(request.longitude());
        } else if (addressChanged || property.getLatitude() == null || property.getLongitude() == null) {
            geocodingService.geocodeAddress(request.address())
                    .ifPresentOrElse(coords -> {
                        property.setLatitude(coords.latitude());
                        property.setLongitude(coords.longitude());
                    }, () -> {
                        if (addressChanged) {
                            property.setLatitude(null);
                            property.setLongitude(null);
                        }
                    });
        }

        Property saved = propertyRepository.save(property);
        if (notificationService != null && saved.isPublished()) {
            notificationService.broadcastNewPropertyNotification(saved);
        }
        return saved;
    }

    public Property updateVisibility(Long propertyId, Long userId, Role role, boolean published) {
        Property property;
        if (role == Role.OWNER) {
            property = propertyRepository.findByIdAndOwnerId(propertyId, userId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found"));
        } else if (role == Role.MANAGER) {
            property = getPropertyForManager(propertyId, userId);
        } else {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only property owners or assigned managers can change visibility");
        }
        property.setPublished(published);
        return propertyRepository.save(property);
    }

    public void deleteProperty(Long propertyId, Long ownerId) {
        Property property = propertyRepository.findByIdAndOwnerId(propertyId, ownerId)
                .orElseThrow(() -> new RuntimeException("property not found"));
        propertyRepository.delete(property);
    }

    public Property getPropertyForManager(Long propertyId, Long managerId) {
        return propertyManagerRepository.findByPropertyIdAndManagerId(propertyId, managerId)
                .orElseThrow(() -> new RuntimeException("property not found"))
                .getProperty();
    }

    public Optional<Coordinates> geocodeAddress(String address) {
        return geocodingService.geocodeAddress(address);
    }
}
