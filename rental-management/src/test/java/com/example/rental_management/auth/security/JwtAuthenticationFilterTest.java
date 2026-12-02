package com.example.rental_management.auth.security;

import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.EnumSet;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class JwtAuthenticationFilterTest {
    private final UserRepository userRepository = mock(UserRepository.class);
    private final JwtService jwtService = new JwtService("0123456789abcdef0123456789abcdef", 60_000);
    private final JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwtService, userRepository);

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void acceptsTokenOnlyWhenAccountIsActiveAndRoleStillAssigned() throws Exception {
        User user = user(Role.TENANT, "ACTIVE");
        when(userRepository.findById(12L)).thenReturn(Optional.of(user));
        MockHttpServletResponse response = invoke(jwtService.generateToken(user));

        assertEquals(200, response.getStatus());
        assertEquals("12", SecurityContextHolder.getContext().getAuthentication().getName());
        assertTrue(SecurityContextHolder.getContext().getAuthentication().getAuthorities()
                .stream().anyMatch(authority -> authority.getAuthority().equals("ROLE_TENANT")));
    }

    @Test
    void rejectsTokenAfterActiveRoleChanges() throws Exception {
        User owner = user(Role.OWNER, "ACTIVE");
        when(userRepository.findById(12L)).thenReturn(Optional.of(owner));
        User tenantTokenSubject = user(Role.TENANT, "ACTIVE");
        MockHttpServletResponse response = invoke(jwtService.generateToken(tenantTokenSubject));

        assertEquals(401, response.getStatus());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void rejectsTokenForInactiveAccount() throws Exception {
        User user = user(Role.TENANT, "DISABLED");
        when(userRepository.findById(12L)).thenReturn(Optional.of(user));

        assertEquals(401, invoke(jwtService.generateToken(user)).getStatus());
    }

    @Test
    void rejectsExpiredToken() throws Exception {
        JwtService shortLived = new JwtService("0123456789abcdef0123456789abcdef", 1);
        User user = user(Role.TENANT, "ACTIVE");
        String token = shortLived.generateToken(user);
        Thread.sleep(5);

        assertEquals(401, invoke(token).getStatus());
        verifyNoInteractions(userRepository);
    }

    private MockHttpServletResponse invoke(String token) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/leases");
        request.setServletPath("/leases");
        request.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = new MockFilterChain();
        filter.doFilter(request, response, chain);
        return response;
    }

    private User user(Role role, String status) {
        User user = new User();
        user.setId(12L);
        user.setRole(role);
        user.setRoles(EnumSet.of(role));
        user.setStatus(status);
        return user;
    }
}
