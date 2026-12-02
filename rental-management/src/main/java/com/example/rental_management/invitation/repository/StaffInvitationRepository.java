package com.example.rental_management.invitation.repository;

import com.example.rental_management.invitation.entity.StaffInvitation;
import com.example.rental_management.user.entity.Role;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface StaffInvitationRepository extends JpaRepository<StaffInvitation, Long> {

    Optional<StaffInvitation> findByTokenHash(String tokenHash);

    Optional<StaffInvitation> findByInviteCodeIgnoreCase(String inviteCode);

    Optional<StaffInvitation> findFirstByEmailIgnoreCaseAndUsedAtIsNullOrderByCreatedAtDesc(String email);

    boolean existsByInviteCode(String inviteCode);

    List<StaffInvitation> findByInvitedByIdOrderByCreatedAtDesc(Long invitedById);

    List<StaffInvitation> findByPropertyIdOrderByCreatedAtDesc(Long propertyId);

    List<StaffInvitation> findByEmailIgnoreCaseAndRoleAndUsedAtIsNotNull(String email, Role role);

    @Modifying
    @Query("UPDATE StaffInvitation s SET s.usedAt = :now WHERE s.id = :id AND s.usedAt IS NULL")
    int markUsedAtomically(@Param("id") Long id, @Param("now") LocalDateTime now);
}
