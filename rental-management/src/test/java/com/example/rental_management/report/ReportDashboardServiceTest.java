package com.example.rental_management.report;

import com.example.rental_management.application.repository.ApplicationRepository;
import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.billing.entity.Payment;
import com.example.rental_management.billing.entity.PaymentStatus;
import com.example.rental_management.billing.repository.PaymentRepository;
import com.example.rental_management.billing.repository.RentChargeRepository;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.maintenance.entity.MaintenanceRequest;
import com.example.rental_management.maintenance.repository.MaintenanceRepository;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.report.dto.*;
import com.example.rental_management.report.repository.ReportRepository;
import com.example.rental_management.report.service.ReportService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReportDashboardServiceTest {

    @Mock ReportRepository reportRepository;
    @Mock PropertyManagerRepository propertyManagerRepository;
    @Mock PropertyRepository propertyRepository;
    @Mock UnitRepository unitRepository;
    @Mock LeaseRepository leaseRepository;
    @Mock ApplicationRepository applicationRepository;
    @Mock PaymentRepository paymentRepository;
    @Mock RentChargeRepository rentChargeRepository;
    @Mock MaintenanceRepository maintenanceRepository;

    @InjectMocks
    ReportService reportService;

    private void authenticate(Long userId, Role role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        userId.toString(),
                        null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))
                )
        );
    }

    @AfterEach
    void clearAuth() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void dashboardOverview_asOwner_calculatesRealMetrics() {
        authenticate(1L, Role.OWNER);

        // Property setup
        Property p = new Property();
        p.setId(10L);
        p.setName("Palm Meadows");
        p.setAddress("123 Palm Ave");
        p.setPropertyType("APARTMENT");

        Unit u1 = new Unit();
        u1.setId(101L);
        u1.setStatus("OCCUPIED");
        u1.setMonthlyRent(new BigDecimal("25000"));

        Unit u2 = new Unit();
        u2.setId(102L);
        u2.setStatus("AVAILABLE");
        u2.setMonthlyRent(new BigDecimal("20000"));

        when(propertyRepository.findByOwnerId(1L)).thenReturn(List.of(p));
        when(unitRepository.findByPropertyId(10L)).thenReturn(List.of(u1, u2));

        // Income setup
        when(paymentRepository.findCompletedByOwner(1L)).thenReturn(Collections.emptyList());
        when(rentChargeRepository.findOutstandingByOwner(1L)).thenReturn(Collections.emptyList());
        when(reportRepository.expensesByOwner(eq(1L), any(), any())).thenReturn(Collections.emptyList());

        // Leases setup
        when(leaseRepository.findByPropertyOwnerId(1L)).thenReturn(Collections.emptyList());
        when(applicationRepository.findByUnitPropertyOwnerId(1L)).thenReturn(Collections.emptyList());

        // Maintenance setup
        MaintenanceRequest mr = new MaintenanceRequest();
        mr.setId(1L);
        mr.setStatus("OPEN");
        mr.setCreatedAt(LocalDateTime.now().minusHours(2));
        when(maintenanceRepository.findByUnitPropertyOwnerId(1L)).thenReturn(List.of(mr));

        ReportsDashboardOverviewResponse response = reportService.getDashboardOverview(null, null);

        assertThat(response.userRole()).isEqualTo("OWNER");
        assertThat(response.propertyOverview().totalProperties()).isEqualTo(1);
        assertThat(response.propertyOverview().totalUnits()).isEqualTo(2);
        assertThat(response.propertyOverview().occupiedUnits()).isEqualTo(1);
        assertThat(response.propertyOverview().vacantUnits()).isEqualTo(1);
        assertThat(response.propertyOverview().occupancyRate()).isEqualTo(50.0);

        assertThat(response.maintenanceOverview().openRequests()).isEqualTo(1);
        assertThat(response.maintenanceOverview().awaitingAction()).isEqualTo(1);
        assertThat(response.maintenanceOverview().resolvedRequests()).isEqualTo(0);
        assertThat(response.incomeOverview().accessRestricted()).isFalse();
        assertThat(response.leaseOverview().accessRestricted()).isFalse();
    }

    @Test
    void dashboardOverview_asMaintenanceStaff_restrictsFinancialAndLeaseData() {
        authenticate(99L, Role.MAINTENANCE_STAFF);

        when(maintenanceRepository.findByAssignedStaffId(99L)).thenReturn(Collections.emptyList());

        ReportsDashboardOverviewResponse response = reportService.getDashboardOverview(null, null);

        assertThat(response.userRole()).isEqualTo("MAINTENANCE_STAFF");
        assertThat(response.incomeOverview().accessRestricted()).isTrue();
        assertThat(response.leaseOverview().accessRestricted()).isTrue();
        assertThat(response.propertyOverview().totalProperties()).isEqualTo(0);
        assertThat(response.propertyOverview().occupancyRate()).isEqualTo(0.0);
    }

    @Test
    void dashboardOverview_emptyProperties_safeZeroDivision() {
        authenticate(2L, Role.OWNER);

        when(propertyRepository.findByOwnerId(2L)).thenReturn(Collections.emptyList());
        when(paymentRepository.findCompletedByOwner(2L)).thenReturn(Collections.emptyList());
        when(rentChargeRepository.findOutstandingByOwner(2L)).thenReturn(Collections.emptyList());
        when(reportRepository.expensesByOwner(eq(2L), any(), any())).thenReturn(Collections.emptyList());
        when(leaseRepository.findByPropertyOwnerId(2L)).thenReturn(Collections.emptyList());
        when(applicationRepository.findByUnitPropertyOwnerId(2L)).thenReturn(Collections.emptyList());
        when(maintenanceRepository.findByUnitPropertyOwnerId(2L)).thenReturn(Collections.emptyList());

        ReportsDashboardOverviewResponse response = reportService.getDashboardOverview(null, null);

        assertThat(response.propertyOverview().totalProperties()).isEqualTo(0);
        assertThat(response.propertyOverview().totalUnits()).isEqualTo(0);
        assertThat(response.propertyOverview().occupancyRate()).isEqualTo(0.0);
        assertThat(response.incomeOverview().collectionRate()).isEqualTo(100.0);
    }
}
