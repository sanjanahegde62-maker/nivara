package com.example.rental_management.user.repository;

import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    Optional<User> findByEmailIgnoreCase(String email);
    @Query("SELECT u FROM User u WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(:email)) ORDER BY u.id ASC")
    List<User> findAllByNormalizedEmail(@Param("email") String email);
    Optional<User> findByGoogleId(String googleId);
    boolean existsByEmail(String email);
    boolean existsByEmailIgnoreCase(String email);
    Optional<User> findByIdAndRole(Long id, Role role);
    List<User> findByRole(Role role);
    List<User> findDistinctByRolesContaining(Role role);

    @Query("SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END FROM User u LEFT JOIN u.roles r " +
           "WHERE u.status = 'ACTIVE' AND (u.role = com.example.rental_management.user.entity.Role.OWNER " +
           "OR r = com.example.rental_management.user.entity.Role.OWNER)")
    boolean existsActiveOwner();

    @Query("SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END FROM User u LEFT JOIN u.roles r " +
           "WHERE u.status = 'ACTIVE' AND (u.role = com.example.rental_management.user.entity.Role.ADMIN " +
           "OR r = com.example.rental_management.user.entity.Role.ADMIN)")
    boolean existsActiveAdmin();
}
