package com.example.rental_management.application.repository;

import com.example.rental_management.application.entity.Application;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, Long> {

    @Query("""
        SELECT DISTINCT a FROM Application a
        JOIN FETCH a.unit u
        JOIN FETCH u.property p
        JOIN FETCH a.tenant t
        WHERE t.id = :tenantId
        ORDER BY a.appliedAt DESC
    """)
    List<Application> findByTenantId(@Param("tenantId") Long tenantId);

    @Query("""
        SELECT DISTINCT a FROM Application a
        JOIN FETCH a.unit u
        JOIN FETCH u.property p
        JOIN FETCH a.tenant t
        WHERE p.owner.id = :ownerId
        ORDER BY a.appliedAt DESC
    """)
    List<Application> findByUnitPropertyOwnerId(@Param("ownerId") Long ownerId);

    boolean existsByUnitIdAndTenantId(Long unitId, Long tenantId);

    @Query("""
        SELECT DISTINCT a FROM Application a
        JOIN FETCH a.unit u
        JOIN FETCH u.property p
        JOIN FETCH a.tenant t
        JOIN PropertyManager pm ON pm.property = p
        WHERE pm.id.managerId = :managerId
        ORDER BY a.appliedAt DESC
    """)
    List<Application> findByManagerId(@Param("managerId") Long managerId);
}
