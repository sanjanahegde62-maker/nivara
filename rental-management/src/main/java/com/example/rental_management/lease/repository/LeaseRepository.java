package com.example.rental_management.lease.repository;

import com.example.rental_management.lease.entity.Lease;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface LeaseRepository extends JpaRepository<Lease, Long> {

    Optional<Lease> findByApplicationId(Long applicationId);

    @Query("""
        SELECT DISTINCT l
        FROM Lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property p
        JOIN FETCH l.tenant t
        WHERE t.id = :tenantId
        ORDER BY l.startDate DESC
    """)
    List<Lease> findByTenantId(@Param("tenantId") Long tenantId);

    @Query("""
        SELECT DISTINCT l
        FROM Lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property p
        JOIN FETCH l.tenant t
        WHERE p.owner.id = :ownerId
        ORDER BY l.startDate DESC
    """)
    List<Lease> findByPropertyOwnerId(@Param("ownerId") Long ownerId);

    @Query("""
        SELECT DISTINCT l
        FROM Lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property p
        JOIN FETCH l.tenant t
        JOIN PropertyManager pm ON pm.property = p
        WHERE pm.id.managerId = :managerId
        ORDER BY l.startDate DESC
    """)
    List<Lease> findByManagerId(@Param("managerId") Long managerId);

    Optional<Lease> findByTenantIdAndUnitIdAndStatus(Long tenantId, Long unitId, String status);

    /**
     * Returns the single ACTIVE lease for a unit, if one exists.
     * Used at lease-creation time to prevent overlap.
     */
    @Query("SELECT l FROM Lease l WHERE l.unit.id = :unitId AND l.status = 'ACTIVE'")
    Optional<Lease> findActiveLeaseForUnit(@Param("unitId") Long unitId);

    /** All active leases — used by the rent-charge generation job. */
    List<Lease> findByStatus(String status);

    /**
     * Active leases whose end date falls between today (inclusive) and
     * the given horizon date (inclusive).  Used by the lease-expiry job
     * to send advance-notice reminders.
     */
    @Query("""
        SELECT l
        FROM Lease l
        WHERE l.status = 'ACTIVE'
          AND l.endDate >= :today
          AND l.endDate <= :horizon
    """)
    List<Lease> findActiveExpiringBetween(
            @Param("today") LocalDate today,
            @Param("horizon") LocalDate horizon);

    /**
     * Active leases whose end date has already passed.
     * Used by the lease-expiry job to transition them to EXPIRED.
     */
    @Query("""
        SELECT l
        FROM Lease l
        WHERE l.status = 'ACTIVE'
          AND l.endDate < :today
    """)
    List<Lease> findActiveExpired(@Param("today") LocalDate today);

    /**
     * Bulk-update expired leases to EXPIRED status.
     * Returns the number of rows updated.
     */
    @Modifying
    @Query("""
        UPDATE Lease l
        SET l.status = 'EXPIRED'
        WHERE l.status = 'ACTIVE'
          AND l.endDate < :today
    """)
    int markExpiredLeases(@Param("today") LocalDate today);
}
