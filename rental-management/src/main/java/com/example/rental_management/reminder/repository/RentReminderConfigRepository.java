package com.example.rental_management.reminder.repository;

import com.example.rental_management.reminder.entity.RentReminderConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface RentReminderConfigRepository extends JpaRepository<RentReminderConfig, Long> {

    Optional<RentReminderConfig> findByLeaseId(Long leaseId);

    List<RentReminderConfig> findByPropertyId(Long propertyId);

    @Query("""
        SELECT rc
        FROM RentReminderConfig rc
        JOIN rc.property p
        WHERE p.owner.id = :ownerId
        ORDER BY rc.createdAt DESC
    """)
    List<RentReminderConfig> findByOwnerId(@Param("ownerId") Long ownerId);

    @Query("""
        SELECT rc
        FROM RentReminderConfig rc
        JOIN rc.property p
        JOIN PropertyManager pm ON pm.property.id = p.id
        WHERE pm.manager.id = :managerId
        ORDER BY rc.createdAt DESC
    """)
    List<RentReminderConfig> findByManagerId(@Param("managerId") Long managerId);

    List<RentReminderConfig> findAllByActiveTrue();
}
