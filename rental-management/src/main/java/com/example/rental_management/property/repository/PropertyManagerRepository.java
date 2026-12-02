package com.example.rental_management.property.repository;

import com.example.rental_management.property.entity.PropertyManager;
import com.example.rental_management.property.entity.PropertyManagerId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PropertyManagerRepository
        extends JpaRepository<PropertyManager, PropertyManagerId> {

    @Query("""
        SELECT pm FROM PropertyManager pm
        JOIN FETCH pm.property p
        JOIN FETCH pm.manager m
        WHERE pm.id.propertyId = :propertyId AND pm.id.managerId = :managerId
    """)
    Optional<PropertyManager> findByPropertyIdAndManagerId(
            @Param("propertyId") Long propertyId,
            @Param("managerId") Long managerId
    );

    @Query("""
        SELECT pm FROM PropertyManager pm
        JOIN FETCH pm.property p
        JOIN FETCH pm.manager m
        WHERE pm.id.managerId = :managerId
    """)
    List<PropertyManager> findByManagerId(@Param("managerId") Long managerId);

    @Query("""
        SELECT pm FROM PropertyManager pm
        JOIN FETCH pm.property p
        JOIN FETCH pm.manager m
        WHERE pm.id.propertyId = :propertyId
    """)
    List<PropertyManager> findByPropertyId(@Param("propertyId") Long propertyId);

    @Modifying
    @Query("DELETE FROM PropertyManager pm WHERE pm.id.propertyId = :propertyId AND pm.id.managerId = :managerId")
    void deleteByPropertyIdAndManagerId(@Param("propertyId") Long propertyId, @Param("managerId") Long managerId);
}
