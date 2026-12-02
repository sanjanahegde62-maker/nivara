package com.example.rental_management.auth;

import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import org.junit.jupiter.api.Test;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.EnumSet;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceWorkspaceRoleTest {
    @Test
    void issuedTokenContainsOnlyTheCurrentActiveWorkspaceRole() {
        byte[] randomKey = new byte[32];
        new SecureRandom().nextBytes(randomKey);
        JwtService jwtService = new JwtService(Base64.getEncoder().encodeToString(randomKey), 60_000);

        User user = new User();
        user.setId(77L);
        user.setRole(Role.TENANT);
        user.setRoles(EnumSet.of(Role.TENANT, Role.MANAGER));

        String tenantToken = jwtService.generateToken(user);
        assertTrue(jwtService.isTokenValid(tenantToken));
        assertEquals("TENANT", jwtService.extractRole(tenantToken));

        user.setRole(Role.MANAGER);
        String managerToken = jwtService.generateToken(user);
        assertEquals("MANAGER", jwtService.extractRole(managerToken));
        assertNotEquals(tenantToken, managerToken);
    }
}
