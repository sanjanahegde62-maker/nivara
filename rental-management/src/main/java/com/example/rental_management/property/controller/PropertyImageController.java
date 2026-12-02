package com.example.rental_management.property.controller;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.property.dto.PropertyImageResponse;
import com.example.rental_management.property.service.PropertyImageService;
import com.example.rental_management.user.entity.Role;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/properties")
public class PropertyImageController {

    private final PropertyImageService propertyImageService;

    public PropertyImageController(PropertyImageService propertyImageService) {
        this.propertyImageService = propertyImageService;
    }

    /**
     * Public GET /properties/images/{fileName} — serves image files directly to browsers.
     */
    @GetMapping("/images/{fileName:.+}")
    public ResponseEntity<Resource> serveImage(@PathVariable String fileName) {
        Resource resource = propertyImageService.loadImageAsResource(fileName);
        String contentType = propertyImageService.getContentType(fileName);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
                .body(resource);
    }

    /**
     * GET /properties/{propertyId}/images — list images for a property.
     */
    @GetMapping("/{propertyId}/images")
    public List<PropertyImageResponse> getPropertyImages(@PathVariable Long propertyId) {
        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();
        return propertyImageService.getImagesForPropertyAuthorized(propertyId, userId, role);
    }

    /**
     * POST /properties/{propertyId}/images — upload photographs (owner only).
     */
    @PostMapping(value = "/{propertyId}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public List<PropertyImageResponse> uploadImages(
            @PathVariable Long propertyId,
            @RequestParam("files") List<MultipartFile> files,
            @RequestParam(value = "coverIndex", required = false) Integer coverIndex
    ) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        return propertyImageService.uploadImages(propertyId, ownerId, files, coverIndex);
    }

    /**
     * DELETE /properties/{propertyId}/images/{imageId} — delete a photograph (owner only).
     */
    @DeleteMapping("/{propertyId}/images/{imageId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteImage(
            @PathVariable Long propertyId,
            @PathVariable Long imageId
    ) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        propertyImageService.deleteImage(propertyId, ownerId, imageId);
    }

    /**
     * PUT or PATCH /properties/{propertyId}/images/{imageId}/cover — designate cover photo.
     */
    @RequestMapping(value = "/{propertyId}/images/{imageId}/cover", method = {RequestMethod.PUT, RequestMethod.PATCH})
    public PropertyImageResponse setCoverImage(
            @PathVariable Long propertyId,
            @PathVariable Long imageId
    ) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        return propertyImageService.setCoverImage(propertyId, ownerId, imageId);
    }

    /**
     * PUT /properties/{propertyId}/images/order — reorder photos (owner only).
     */
    @PutMapping("/{propertyId}/images/order")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reorderImages(
            @PathVariable Long propertyId,
            @RequestBody List<Long> imageIds
    ) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        propertyImageService.reorderImages(propertyId, ownerId, imageIds);
    }

    private void requireOwner() {
        if (SecurityUtil.getCurrentUserRole() != Role.OWNER) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Only property owners can manage property images");
        }
    }
}
