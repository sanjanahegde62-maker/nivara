package com.example.rental_management.user.controller;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.user.dto.ProfileUpdateRequest;
import com.example.rental_management.user.dto.UserProfileResponse;
import com.example.rental_management.user.service.UserProfileService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/users/me")
public class UserProfileController {
    private final UserProfileService userProfileService;

    public UserProfileController(UserProfileService userProfileService) {
        this.userProfileService = userProfileService;
    }

    @GetMapping
    public UserProfileResponse getProfile() {
        return userProfileService.getProfile(SecurityUtil.getCurrentUserId());
    }

    @PatchMapping
    public UserProfileResponse updateProfile(@Valid @RequestBody ProfileUpdateRequest request) {
        return userProfileService.updateProfile(SecurityUtil.getCurrentUserId(), request);
    }
}
