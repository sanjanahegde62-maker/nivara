package com.example.rental_management.onboarding.repository;

import com.example.rental_management.onboarding.entity.OwnerOnboardingRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface OwnerOnboardingRepository extends JpaRepository<OwnerOnboardingRequest, Long> {

    @Query("SELECT r FROM OwnerOnboardingRequest r LEFT JOIN FETCH r.reviewedBy LEFT JOIN FETCH r.user WHERE UPPER(r.status) = UPPER(:status) ORDER BY r.createdAt DESC")
    List<OwnerOnboardingRequest> findByStatusOrderByCreatedAtDesc(@Param("status") String status);

    @Query("SELECT r FROM OwnerOnboardingRequest r LEFT JOIN FETCH r.reviewedBy LEFT JOIN FETCH r.user ORDER BY r.createdAt DESC")
    List<OwnerOnboardingRequest> findAllByOrderByCreatedAtDesc();

    Optional<OwnerOnboardingRequest> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCaseAndStatus(String email, String status);

    boolean existsByUserIdAndStatus(Long userId, String status);

    @Query("SELECT r FROM OwnerOnboardingRequest r LEFT JOIN FETCH r.reviewedBy LEFT JOIN FETCH r.user WHERE r.user.id = :userId OR LOWER(r.email) = LOWER(:email) ORDER BY r.createdAt DESC")
    List<OwnerOnboardingRequest> findByUserIdOrEmailOrderByCreatedAtDesc(@Param("userId") Long userId,
            @Param("email") String email);
}
