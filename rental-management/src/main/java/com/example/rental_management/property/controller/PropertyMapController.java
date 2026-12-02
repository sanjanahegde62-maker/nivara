package com.example.rental_management.property.controller;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.property.dto.Coordinates;
import com.example.rental_management.property.dto.PropertyMapResponse;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.service.PropertyMapService;
import com.example.rental_management.property.service.PropertyService;
import com.example.rental_management.user.entity.Role;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/properties")
public class PropertyMapController {

    private final PropertyMapService propertyMapService;
    private final PropertyService propertyService;

    public PropertyMapController(PropertyMapService propertyMapService, PropertyService propertyService) {
        this.propertyMapService = propertyMapService;
        this.propertyService = propertyService;
    }

    /**
     * GET /properties/geocode?address=... — Geocode an address to preview coordinates.
     */
    @GetMapping("/geocode")
    public ResponseEntity<Coordinates> geocodeAddress(@RequestParam("address") String address) {
        return propertyService.geocodeAddress(address)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    /**
     * GET /properties/{propertyId}/map-info — Metadata about uploaded property map.
     */
    @GetMapping("/{propertyId}/map-info")
    public PropertyMapResponse getMapInfo(@PathVariable Long propertyId) {
        Long currentUserId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        Property property = propertyMapService.getPropertyWithReadAccess(propertyId, currentUserId, role);

        if (property.getMapFileName() == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No map uploaded for this property");
        }

        return new PropertyMapResponse(
                property.getId(),
                property.getMapFileName(),
                property.getMapOriginalFileName(),
                property.getMapContentType(),
                property.getMapFileSize(),
                property.getMapUploadedAt(),
                "/properties/" + property.getId() + "/map-file"
        );
    }

    /**
     * GET /properties/{propertyId}/map-file — Serves the uploaded property map / site plan.
     * Enforces role-based property access: Owner, Manager, Tenant, and Maintenance Staff.
     */
    @GetMapping("/{propertyId}/map-file")
    public ResponseEntity<Resource> serveMapFile(@PathVariable Long propertyId) {
        Long currentUserId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        Property property = propertyMapService.getPropertyWithReadAccess(propertyId, currentUserId, role);
        Resource resource = propertyMapService.loadMapFileResource(propertyId, currentUserId, role);

        String contentType = property.getMapContentType();
        if (contentType == null || contentType.isBlank()) {
            contentType = MediaType.APPLICATION_OCTET_STREAM_VALUE;
        }

        String originalName = property.getMapOriginalFileName();
        if (originalName == null || originalName.isBlank()) {
            originalName = "property-map";
        }

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + originalName + "\"")
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=3600")
                .body(resource);
    }

    /**
     * POST /properties/{propertyId}/map-file — Upload or replace property map (Owner only).
     */
    @PostMapping(value = "/{propertyId}/map-file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public PropertyMapResponse uploadOrReplaceMap(
            @PathVariable Long propertyId,
            @RequestParam("file") MultipartFile file
    ) {
        Long currentUserId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        return propertyMapService.uploadOrReplaceMap(propertyId, currentUserId, role, file);
    }

    /**
     * DELETE /properties/{propertyId}/map-file — Remove uploaded property map (Owner only).
     */
    @DeleteMapping("/{propertyId}/map-file")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMap(@PathVariable Long propertyId) {
        Long currentUserId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        propertyMapService.removeMap(propertyId, currentUserId, role);
    }
}
