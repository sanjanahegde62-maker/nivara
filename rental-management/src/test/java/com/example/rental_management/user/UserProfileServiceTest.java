package com.example.rental_management.user;

import com.example.rental_management.user.dto.ProfileUpdateRequest;
import com.example.rental_management.user.dto.UserProfileResponse;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import com.example.rental_management.user.service.UserProfileService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserProfileServiceTest {
    @Mock UserRepository userRepository;
    @InjectMocks UserProfileService userProfileService;
    private User user;

    @BeforeEach
    void setUp() {
        user = new User();
        user.setId(9L);
        user.setName("Profile User");
        user.setEmail("profile@example.test");
        user.setPasswordHash("never returned");
        user.setPhone("5551234567");
        user.setRole(Role.TENANT);
        user.setRoles(EnumSet.of(Role.TENANT, Role.MANAGER));
        user.setEmailVerified(true);
        user.setStatus("ACTIVE");
        user.setCreatedAt(LocalDateTime.now());
        user.setUpdatedAt(LocalDateTime.now());
    }

    @Test
    void profileReturnsOnlySafeFieldsAndAssignedRoles() {
        when(userRepository.findById(9L)).thenReturn(Optional.of(user));
        UserProfileResponse profile = userProfileService.getProfile(9L);

        assertEquals("profile@example.test", profile.email());
        assertEquals("5551234567", profile.phone());
        assertTrue(profile.emailVerified());
        assertEquals(EnumSet.of(Role.TENANT, Role.MANAGER), profile.roles());
        assertFalse(Arrays.stream(UserProfileResponse.class.getRecordComponents())
                .anyMatch(component -> component.getName().toLowerCase().contains("password")));
    }

    @Test
    void updateProfileChangesOnlySupportedPersonalDetails() {
        when(userRepository.findById(9L)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        UserProfileResponse updated = userProfileService.updateProfile(9L,
                new ProfileUpdateRequest("  Updated Name ", " 5550001234 "));

        assertEquals("Updated Name", updated.name());
        assertEquals("5550001234", updated.phone());
        assertEquals("profile@example.test", updated.email());
        assertEquals(EnumSet.of(Role.TENANT, Role.MANAGER), updated.roles());
        assertEquals("never returned", user.getPasswordHash());
    }
}
