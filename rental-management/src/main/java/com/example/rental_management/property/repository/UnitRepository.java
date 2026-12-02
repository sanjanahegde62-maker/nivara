package com.example.rental_management.property.repository;

import com.example.rental_management.property.entity.Unit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UnitRepository extends JpaRepository<Unit, Long> {
  @Query("""
          SELECT u FROM Unit u
          JOIN FETCH u.property p
          WHERE p.id = :propertyId
          ORDER BY u.unitNumber ASC
      """)
  List<Unit> findByPropertyId(Long propertyId);

  Optional<Unit> findByIdAndPropertyId(Long id, Long propertyId);

  List<Unit> findByStatus(String status);

  List<Unit> findByStatusIn(Collection<String> statuses);

  @Query("""
          SELECT u FROM Unit u
          JOIN FETCH u.property p
          WHERE p.published = true
            AND UPPER(u.status) IN ('AVAILABLE', 'VACANT')
            AND NOT EXISTS (
              SELECT l FROM Lease l
              WHERE l.unit.id = u.id AND UPPER(l.status) = 'ACTIVE'
            )
          ORDER BY p.name ASC, u.unitNumber ASC
      """)
  List<Unit> findAvailableUnits();
}
