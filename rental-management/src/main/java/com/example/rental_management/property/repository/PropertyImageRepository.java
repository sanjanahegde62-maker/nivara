package com.example.rental_management.property.repository;

import com.example.rental_management.property.entity.PropertyImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PropertyImageRepository extends JpaRepository<PropertyImage, Long> {

    List<PropertyImage> findByPropertyIdOrderByDisplayOrderAscIdAsc(Long propertyId);

    Optional<PropertyImage> findByPropertyIdAndIsCoverTrue(Long propertyId);

    Optional<PropertyImage> findByIdAndPropertyId(Long id, Long propertyId);

    Optional<PropertyImage> findByFileName(String fileName);

    void deleteByPropertyId(Long propertyId);

    @Modifying
    @Query("UPDATE PropertyImage pi SET pi.isCover = false WHERE pi.property.id = :propertyId")
    void clearCoverFlags(@Param("propertyId") Long propertyId);
}
