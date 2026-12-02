package com.example.rental_management.user.dto;

import com.example.rental_management.user.entity.Role;

import java.util.Set;

public record UserProfileResponse(
        Long id,
        String name,
        String email,
        String phone,
        boolean emailVerified,
        Role role,
        Set<Role> roles
) {
}
