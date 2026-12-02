package com.example.rental_management.property.controller;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.property.dto.*;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.service.PropertyImageService;
import com.example.rental_management.property.service.PropertyMapService;
import com.example.rental_management.property.service.PropertyManagerService;
import com.example.rental_management.property.service.PropertyService;
import com.example.rental_management.property.service.UnitService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;

@RestController
@RequestMapping("/properties")
public class PropertyController {

    private final PropertyService propertyService;
    private final PropertyManagerService propertyManagerService;
    private final PropertyManagerRepository propertyManagerRepository;
    private final UnitService unitService;
    private final PropertyImageService propertyImageService;
    private final PropertyMapService propertyMapService;

    public PropertyController(PropertyService propertyService,
                              PropertyManagerService propertyManagerService,
                              PropertyManagerRepository propertyManagerRepository,
                              UnitService unitService,
                              PropertyImageService propertyImageService,
                              PropertyMapService propertyMapService) {
        this.propertyService = propertyService;
        this.propertyManagerService = propertyManagerService;
        this.propertyManagerRepository = propertyManagerRepository;
        this.unitService = unitService;
        this.propertyImageService = propertyImageService;
        this.propertyMapService = propertyMapService;
    }

    /** GET /properties — list all properties visible to the current user */
    @GetMapping
    @Transactional(readOnly = true)
    public List<PropertyResponse> listProperties() {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        if (role == Role.OWNER) {
            return propertyService.getMyProperties(userId)
                    .stream().map(this::toResponse).toList();
        } else if (role == Role.MANAGER) {
            return propertyManagerRepository.findByManagerId(userId)
                    .stream().map(pm -> toResponse(pm.getProperty())).toList();
        } else {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Only owners and managers can list properties");
        }
    }

    /**
     * GET /properties/{id} — full property detail with units and managers.
     * OWNER sees own properties; MANAGER sees assigned properties.
     */
    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public PropertyDetailResponse getProperty(@PathVariable Long id) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        Property property;
        if (role == Role.OWNER) {
            property = propertyService.getMyProperty(id, userId);
        } else if (role == Role.MANAGER) {
            property = propertyService.getPropertyForManager(id, userId);
        } else {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "You are not allowed to access this property");
        }

        // Units — authorization already verified above
        var units = unitService.getUnitsForProperty(id)
                .stream()
                .map(u -> new UnitResponse(
                        u.getId(),
                        u.getProperty().getId(),
                        u.getUnitNumber(),
                        u.getUnitType(),
                        u.getMonthlyRent(),
                        u.getStatus(),
                        u.getCreatedAt().toString(),
                        u.getUpdatedAt().toString()))
                .toList();

        // Managers
        var managers = propertyManagerRepository.findByPropertyId(id)
                .stream()
                .map(ManagerAssignmentResponse::from)
                .toList();

        int occupied = (int) units.stream()
                .filter(u -> "OCCUPIED".equalsIgnoreCase(u.status()))
                .count();

        var images = propertyImageService.getImagesForProperty(id);
        String coverUrl = images.stream()
                .filter(PropertyImageResponse::isCover)
                .findFirst()
                .map(PropertyImageResponse::url)
                .orElseGet(() -> images.isEmpty() ? null : images.get(0).url());

        String mapUrl = property.getMapFileName() != null ? "/properties/" + property.getId() + "/map-file" : null;

        return new PropertyDetailResponse(
                property.getId(),
                property.getName(),
                property.getAddress(),
                property.getPropertyType(),
                property.getDescription(),
                units.size(),
                occupied,
                units.size() - occupied,
                property.getCreatedAt(),
                property.getUpdatedAt(),
                units,
                managers,
                coverUrl,
                images,
                property.getLatitude(),
                property.getLongitude(),
                property.getMapFileName(),
                property.getMapOriginalFileName(),
                property.getMapContentType(),
                property.getMapFileSize(),
                mapUrl,
                property.isPublished()
        );
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public PropertyResponse createProperty(@RequestBody PropertyRequest request) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        Property property = new Property();
        property.setName(request.name());
        property.setAddress(request.address());
        property.setPropertyType(request.propertyType());
        property.setDescription(request.description());
        property.setPublished(request.isPublished() == null || request.isPublished());
        User owner = new User();
        owner.setId(ownerId);
        property.setOwner(owner);
        Property createdProperty = propertyService.createProperty(property, request.latitude(), request.longitude());
        return toResponse(createdProperty);
    }

    @PutMapping("/{id}")
    @Transactional
    public PropertyResponse updateProperty(
            @PathVariable Long id,
            @RequestBody PropertyRequest request) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        Property updatedProperty = propertyService.updateProperty(id, ownerId, request);
        return toResponse(updatedProperty);
    }

    @PatchMapping("/{id}/visibility")
    @Transactional
    public PropertyResponse updateVisibility(
            @PathVariable Long id,
            @RequestBody java.util.Map<String, Boolean> body) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        Boolean published = body != null ? body.get("published") : null;
        if (published == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "published boolean field is required");
        }
        Property updated = propertyService.updateVisibility(id, userId, role, published);
        return toResponse(updated);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteProperty(@PathVariable Long id) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        Property existing = propertyService.getMyProperty(id, ownerId);
        propertyImageService.deleteImagesForProperty(id, ownerId);
        if (existing.getMapFileName() != null) {
            propertyMapService.removeMap(id, ownerId, Role.OWNER);
        }
        propertyService.deleteProperty(id, ownerId);
    }

    /** GET /properties/{propertyId}/managers — list managers assigned to a property */
    @GetMapping("/{propertyId}/managers")
    @Transactional(readOnly = true)
    public List<ManagerAssignmentResponse> listManagers(@PathVariable Long propertyId) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        // Verify the caller has access to this property
        if (role == Role.OWNER) {
            propertyService.getMyProperty(propertyId, userId);
        } else if (role == Role.MANAGER) {
            propertyService.getPropertyForManager(propertyId, userId);
        } else {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }
        return propertyManagerRepository.findByPropertyId(propertyId)
                .stream()
                .map(ManagerAssignmentResponse::from)
                .toList();
    }

    @PostMapping("/{propertyId}/managers/{managerId}")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public void assignManager(@PathVariable Long propertyId, @PathVariable Long managerId) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        propertyManagerService.assignManager(propertyId, ownerId, managerId);
    }

    @DeleteMapping("/{propertyId}/managers/{managerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void removeManager(
            @PathVariable Long propertyId,
            @PathVariable Long managerId) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        propertyManagerService.removeManager(propertyId, ownerId, managerId);
    }

    private PropertyResponse toResponse(Property property) {
        var images = propertyImageService.getImagesForProperty(property.getId());
        String coverUrl = images.stream()
                .filter(PropertyImageResponse::isCover)
                .findFirst()
                .map(PropertyImageResponse::url)
                .orElseGet(() -> images.isEmpty() ? null : images.get(0).url());

        var units = unitService.getUnitsForProperty(property.getId());
        BigDecimal minRent = units.stream()
                .map(com.example.rental_management.property.entity.Unit::getMonthlyRent)
                .filter(Objects::nonNull)
                .min(BigDecimal::compareTo)
                .orElse(null);
        BigDecimal maxRent = units.stream()
                .map(com.example.rental_management.property.entity.Unit::getMonthlyRent)
                .filter(Objects::nonNull)
                .max(BigDecimal::compareTo)
                .orElse(null);
        int totalUnits = units.size();
        int availableUnits = (int) units.stream()
                .filter(u -> "AVAILABLE".equalsIgnoreCase(u.getStatus()) || "VACANT".equalsIgnoreCase(u.getStatus()))
                .count();

        String mapUrl = property.getMapFileName() != null ? "/properties/" + property.getId() + "/map-file" : null;

        return new PropertyResponse(
                property.getId(),
                property.getName(),
                property.getAddress(),
                property.getPropertyType(),
                property.getDescription(),
                property.getCreatedAt(),
                property.getUpdatedAt(),
                coverUrl,
                images,
                minRent,
                maxRent,
                totalUnits,
                availableUnits,
                property.getLatitude(),
                property.getLongitude(),
                property.getMapFileName(),
                property.getMapOriginalFileName(),
                property.getMapContentType(),
                property.getMapFileSize(),
                mapUrl,
                property.isPublished()
        );
    }

    private void requireOwner() {
        if (SecurityUtil.getCurrentUserRole() != Role.OWNER) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Only property owners can perform this action");
        }
    }
}
