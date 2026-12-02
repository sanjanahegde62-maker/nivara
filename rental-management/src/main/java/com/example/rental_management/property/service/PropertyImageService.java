package com.example.rental_management.property.service;

import com.example.rental_management.property.dto.PropertyImageResponse;
import com.example.rental_management.user.entity.Role;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

public interface PropertyImageService {

    List<PropertyImageResponse> getImagesForProperty(Long propertyId);

    List<PropertyImageResponse> getImagesForPropertyAuthorized(Long propertyId, Long userId, Role role);

    PropertyImageResponse uploadImage(Long propertyId, Long ownerId, MultipartFile file, boolean isCover, Integer displayOrder);

    List<PropertyImageResponse> uploadImages(Long propertyId, Long ownerId, List<MultipartFile> files, Integer coverIndex);

    void deleteImage(Long propertyId, Long ownerId, Long imageId);

    PropertyImageResponse setCoverImage(Long propertyId, Long ownerId, Long imageId);

    void reorderImages(Long propertyId, Long ownerId, List<Long> imageIds);

    Resource loadImageAsResource(String fileName);

    String getContentType(String fileName);

    void deleteImagesForProperty(Long propertyId);

    void deleteImagesForProperty(Long propertyId, Long ownerId);
}
