package com.example.rental_management.maintenance.repository;

import com.example.rental_management.maintenance.entity.MaintenanceRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MaintenanceRepository extends JpaRepository<MaintenanceRequest, Long> {

    @Query("""
        SELECT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        WHERE s.id = :staffId
        ORDER BY mr.createdAt DESC
    """)
    List<MaintenanceRequest> findByAssignedStaffId(@Param("staffId") Long staffId);

    @Query("""
        SELECT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        WHERE mr.status = 'OPEN' AND p.id IN :propertyIds
        ORDER BY mr.createdAt DESC
    """)
    List<MaintenanceRequest> findOpenByPropertyIds(@Param("propertyIds") List<Long> propertyIds);

    @Query("""
        SELECT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        WHERE t.id = :tenantId
        ORDER BY mr.createdAt DESC
    """)
    List<MaintenanceRequest> findByTenantId(@Param("tenantId") Long tenantId);

    List<MaintenanceRequest> findByUnitId(Long unitId);

    List<MaintenanceRequest> findByStatus(String status);

    @Query("""
        SELECT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        WHERE p.owner.id = :ownerId
        ORDER BY mr.createdAt DESC
    """)
    List<MaintenanceRequest> findByUnitPropertyOwnerId(@Param("ownerId") Long ownerId);

    @Query("""
        SELECT DISTINCT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        JOIN PropertyManager pm ON pm.property = p
        WHERE pm.id.managerId = :managerId
        ORDER BY mr.createdAt DESC
    """)
    List<MaintenanceRequest> findByManagerId(@Param("managerId") Long managerId);

    @Query("""
        SELECT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        WHERE mr.id = :id AND t.id = :tenantId
    """)
    Optional<MaintenanceRequest> findByIdAndTenantId(@Param("id") Long id, @Param("tenantId") Long tenantId);

    @Query("""
        SELECT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        WHERE mr.id = :id AND p.owner.id = :ownerId
    """)
    Optional<MaintenanceRequest> findByIdAndUnitPropertyOwnerId(@Param("id") Long id, @Param("ownerId") Long ownerId);

    @Query("""
        SELECT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        WHERE mr.id = :id AND s.id = :staffId
    """)
    Optional<MaintenanceRequest> findByIdAndAssignedStaffId(@Param("id") Long id, @Param("staffId") Long staffId);

    @Query("""
        SELECT DISTINCT mr FROM MaintenanceRequest mr
        JOIN FETCH mr.unit u
        JOIN FETCH u.property p
        JOIN FETCH mr.tenant t
        LEFT JOIN FETCH mr.assignedStaff s
        JOIN PropertyManager pm ON pm.property = p
        WHERE mr.id = :requestId AND pm.id.managerId = :managerId
    """)
    Optional<MaintenanceRequest> findByIdAndManagerId(
            @Param("requestId") Long requestId,
            @Param("managerId") Long managerId
    );
}
