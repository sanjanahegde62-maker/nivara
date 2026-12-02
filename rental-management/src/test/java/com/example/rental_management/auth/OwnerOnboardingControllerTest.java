package com.example.rental_management.auth;

import com.example.rental_management.common.GlobalExceptionHandler;
import com.example.rental_management.onboarding.controller.OwnerOnboardingController;
import com.example.rental_management.onboarding.dto.OwnerOnboardingResponse;
import com.example.rental_management.onboarding.service.OwnerOnboardingService;
import com.example.rental_management.auth.service.JwtService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class OwnerOnboardingControllerTest {

    @Mock
    private OwnerOnboardingService onboardingService;

    @Mock
    private JwtService jwtService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        OwnerOnboardingController controller = new OwnerOnboardingController(onboardingService, jwtService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(Long userId, String roleName) {
        var auth = new UsernamePasswordAuthenticationToken(
                userId.toString(),
                null,
                List.of(new SimpleGrantedAuthority("ROLE_" + roleName))
        );
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    @Test
    @DisplayName("Platform ADMIN can retrieve pending owner onboarding applications; OWNER is denied with 403")
    void adminCanListPendingOnboardingRequests_ownerDenied() throws Exception {
        authenticateAs(1955L, "OWNER");
        mockMvc.perform(get("/owner-onboarding"))
                .andExpect(status().isForbidden());

        authenticateAs(9001L, "ADMIN");

        OwnerOnboardingResponse pending = new OwnerOnboardingResponse(
                1L,
                "sanjana hegde",
                "sanjanahegde626@gmail.com",
                "9632439369",
                null,
                4,
                "PENDING",
                null,
                null,
                null,
                LocalDateTime.now(),
                null
        );
        when(onboardingService.listRequests(null)).thenReturn(List.of(pending));

        mockMvc.perform(get("/owner-onboarding"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].name").value("sanjana hegde"))
                .andExpect(jsonPath("$[0].email").value("sanjanahegde626@gmail.com"))
                .andExpect(jsonPath("$[0].status").value("PENDING"));
    }

    @Test
    @DisplayName("Platform ADMIN can approve pending owner onboarding application; OWNER is denied with 403")
    void adminCanApprovePendingOnboardingRequest_ownerDenied() throws Exception {
        authenticateAs(1955L, "OWNER");
        mockMvc.perform(post("/owner-onboarding/1/approve"))
                .andExpect(status().isForbidden());

        authenticateAs(9001L, "ADMIN");

        OwnerOnboardingResponse approved = new OwnerOnboardingResponse(
                1L,
                "sanjana hegde",
                "sanjanahegde626@gmail.com",
                "9632439369",
                null,
                4,
                "APPROVED",
                9001L,
                "Platform Admin",
                LocalDateTime.now(),
                LocalDateTime.now().minusMinutes(5),
                null
        );
        when(onboardingService.approveRequest(1L, 9001L)).thenReturn(approved);

        mockMvc.perform(post("/owner-onboarding/1/approve"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.reviewedById").value(9001));
    }

    @Test
    @DisplayName("TENANT and MANAGER are denied access to Owner Requests endpoints with 403")
    void nonOwnerDeniedOwnerRequests() throws Exception {
        authenticateAs(500L, "TENANT");
        mockMvc.perform(get("/owner-onboarding")).andExpect(status().isForbidden());
        mockMvc.perform(post("/owner-onboarding/1/approve")).andExpect(status().isForbidden());

        authenticateAs(600L, "MANAGER");
        mockMvc.perform(get("/owner-onboarding")).andExpect(status().isForbidden());
        verifyNoInteractions(onboardingService);
    }
}
