package com.example.rental_management.property.service;

import com.example.rental_management.property.dto.PropertyMapResponse;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.user.entity.Role;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

public interface PropertyMapService {

    PropertyMapResponse uploadOrReplaceMap(Long propertyId, Long currentUserId, Role role, MultipartFile file);

    void removeMap(Long propertyId, Long currentUserId, Role role);

    Property getPropertyWithReadAccess(Long propertyId, Long currentUserId, Role role);

    Resource loadMapFileResource(Long propertyId, Long currentUserId, Role role);
}
