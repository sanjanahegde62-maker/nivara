package com.example.rental_management.property;

import com.example.rental_management.application.dto.ApplicationResponse;
import com.example.rental_management.application.service.ApplicationService;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.support.TestFixtures;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * F4 — Available Units browsing and enriched ApplicationResponse tests.
 *
 * Covers:
 * - GET /units/available returns only AVAILABLE units with property context
 * - GET /units/available excludes OCCUPIED units
 * - ApplicationResponse now includes propertyId, propertyName, propertyAddress
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@Transactional
class AvailableUnitsTest {

    @Autowired MockMvc mockMvc;
    @Autowired JwtService jwtService;
    @Autowired TestFixtures fixtures;
    @Autowired UnitRepository unitRepository;
    @Autowired UserRepository userRepository;
    @Autowired ApplicationService applicationService;

    // ── Helper: build a JWT for any user ────────────────────────────────────────

    private String tokenFor(User user) {
        return jwtService.generateToken(user);
    }

    // ── Helper: create a standalone TENANT user ──────────────────────────────────

    private User createTenant() {
        String uid = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        User t = new User();
        t.setName("Tenant-" + uid);
        t.setEmail("tenant-" + uid + "@test.example");
        t.setPasswordHash("hash");
        t.setRole(Role.TENANT);
        t.setStatus("ACTIVE");
        LocalDateTime now = LocalDateTime.now();
        t.setCreatedAt(now);
        t.setUpdatedAt(now);
        return userRepository.save(t);
    }

    // ── Helper: create an AVAILABLE unit attached to the fixture property ────────

    private Unit createAvailableUnit(Lease lease) {
        Unit u = new Unit();
        u.setProperty(lease.getUnit().getProperty());
        u.setUnitNumber("AV-" + UUID.randomUUID().toString().substring(0, 6));
        u.setUnitType("STUDIO");
        u.setMonthlyRent(new BigDecimal("900.00"));
        u.setStatus("AVAILABLE");
        return unitRepository.save(u);
    }

    // ════════════════════════════════════════════════════════════════════════════
    // AU1 — GET /units/available returns AVAILABLE units with property context
    // ════════════════════════════════════════════════════════════════════════════

    @Test
    void availableUnits_areListed_withPropertyContext() throws Exception {
        Lease lease = fixtures.createActiveLease();
        Unit available = createAvailableUnit(lease);
        User tenant = createTenant();

        mockMvc.perform(get("/units/available")
                        .header("Authorization", "Bearer " + tokenFor(tenant)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.unitId == " + available.getId() + ")].unitNumber")
                        .value(available.getUnitNumber()))
                .andExpect(jsonPath("$[?(@.unitId == " + available.getId() + ")].propertyId")
                        .value(available.getProperty().getId().intValue()))
                .andExpect(jsonPath("$[?(@.unitId == " + available.getId() + ")].propertyName")
                        .value(available.getProperty().getName()))
                .andExpect(jsonPath("$[?(@.unitId == " + available.getId() + ")].propertyAddress")
                        .value(available.getProperty().getAddress()));
    }

    // ════════════════════════════════════════════════════════════════════════════
    // AU2 — OCCUPIED units do NOT appear in /units/available
    // ════════════════════════════════════════════════════════════════════════════

    @Test
    void occupiedUnit_doesNotAppearInAvailableList() throws Exception {
        Lease lease = fixtures.createActiveLease();
        // The fixture unit is OCCUPIED
        Long occupiedUnitId = lease.getUnit().getId();
        User tenant = createTenant();

        mockMvc.perform(get("/units/available")
                        .header("Authorization", "Bearer " + tokenFor(tenant)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.unitId == " + occupiedUnitId + ")]").isEmpty());
    }

    // ════════════════════════════════════════════════════════════════════════════
    // AU3 — Public marketplace allows unauthenticated browsing of published units
    // ════════════════════════════════════════════════════════════════════════════

    @Test
    void unauthenticated_canBrowsePublishedAvailableUnits() throws Exception {
        Lease lease = fixtures.createActiveLease();
        Unit available = createAvailableUnit(lease);

        mockMvc.perform(get("/units/available"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.unitId == " + available.getId() + ")].unitNumber")
                        .value(available.getUnitNumber()))
                .andExpect(jsonPath("$[*].ownerId").doesNotExist())
                .andExpect(jsonPath("$[*].ownerEmail").doesNotExist());
    }

    // ════════════════════════════════════════════════════════════════════════════
    // AU4 — ApplicationResponse includes propertyId, propertyName, propertyAddress
    // ════════════════════════════════════════════════════════════════════════════

    @Test
    void applicationResponse_includesPropertyContext() {
        Lease lease = fixtures.createActiveLease();
        User tenant = createTenant();

        // Create an AVAILABLE unit to apply to
        Unit available = createAvailableUnit(lease);

        // Authenticate as tenant in security context
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        tenant.getId().toString(), null,
                        List.of(new SimpleGrantedAuthority("ROLE_TENANT"))));

        try {
            ApplicationResponse resp = applicationService.createApplication(
                    available.getId(), tenant.getId());

            assertThat(resp.propertyId()).isEqualTo(available.getProperty().getId());
            assertThat(resp.propertyName()).isEqualTo(available.getProperty().getName());
            assertThat(resp.propertyAddress()).isEqualTo(available.getProperty().getAddress());
            assertThat(resp.unitId()).isEqualTo(available.getId());
            assertThat(resp.tenantId()).isEqualTo(tenant.getId());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    // ════════════════════════════════════════════════════════════════════════════
    // AU5 — Applying to an OCCUPIED unit returns 409
    // ════════════════════════════════════════════════════════════════════════════

    @Test
    void applyToOccupiedUnit_returns409() throws Exception {
        Lease lease = fixtures.createActiveLease();
        User tenant = createTenant();
        Long occupiedUnitId = lease.getUnit().getId();

        mockMvc.perform(post("/applications/units/" + occupiedUnitId)
                        .header("Authorization", "Bearer " + tokenFor(tenant)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("unit is not available for application"));
    }

    // ════════════════════════════════════════════════════════════════════════════
    // AU6 — Applying twice to the same unit returns 409
    // ════════════════════════════════════════════════════════════════════════════

    @Test
    void applyTwice_returns409() throws Exception {
        Lease lease = fixtures.createActiveLease();
        User tenant = createTenant();
        Unit available = createAvailableUnit(lease);

        // First application succeeds
        mockMvc.perform(post("/applications/units/" + available.getId())
                        .header("Authorization", "Bearer " + tokenFor(tenant)))
                .andExpect(status().isCreated());

        // Second application on the same unit by same tenant
        mockMvc.perform(post("/applications/units/" + available.getId())
                        .header("Authorization", "Bearer " + tokenFor(tenant)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("you have already applied for this unit"));
    }
}
