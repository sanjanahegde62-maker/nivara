package com.example.rental_management.auth.dto;

import com.example.rental_management.user.entity.Role;
import java.util.Set;

public record LoginResponse(
        Long id,
        String name,
        String email,
        Role role,
        String token,
        Set<Role> roles,
        boolean emailVerified,
        String authProvider
) {
    public LoginResponse(Long id, String name, String email, Role role, String token, Set<Role> roles) {
        this(id, name, email, role, token, roles, false, "LOCAL");
    }
}
