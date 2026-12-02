package com.example.rental_management.property;

import com.example.rental_management.application.repository.ApplicationRepository;
import com.example.rental_management.lease.entity.Lease;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.maintenance.entity.MaintenanceRequest;
import com.example.rental_management.maintenance.repository.MaintenanceRepository;
import com.example.rental_management.property.dto.Coordinates;
import com.example.rental_management.property.dto.PropertyMapResponse;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.PropertyManager;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.property.service.PropertyMapServiceImpl;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.nio.file.Path;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PropertyMapServiceTest {

    private PropertyRepository propertyRepository;
    private PropertyManagerRepository propertyManagerRepository;
    private LeaseRepository leaseRepository;
    private ApplicationRepository applicationRepository;
    private MaintenanceRepository maintenanceRepository;
    private UnitRepository unitRepository;
    private PropertyMapServiceImpl service;

    @TempDir
    Path tempUploadDir;

    private Property property;
    private User owner;

    @BeforeEach
    void setUp() {
        propertyRepository = mock(PropertyRepository.class);
        propertyManagerRepository = mock(PropertyManagerRepository.class);
        leaseRepository = mock(LeaseRepository.class);
        applicationRepository = mock(ApplicationRepository.class);
        maintenanceRepository = mock(MaintenanceRepository.class);
        unitRepository = mock(UnitRepository.class);

        service = new PropertyMapServiceImpl(
                propertyRepository,
                propertyManagerRepository,
                leaseRepository,
                applicationRepository,
                maintenanceRepository,
                unitRepository,
                tempUploadDir.toString()
        );
        service.init();

        owner = new User();
        owner.setId(10L);

        property = new Property();
        property.setId(1L);
        property.setOwner(owner);
        property.setName("Green Towers");
        property.setAddress("12 Residency Road, Bengaluru");

        when(propertyRepository.findById(1L)).thenReturn(Optional.of(property));
    }

    @Test
    void coordinates_validationWorksCorrectly() {
        assertTrue(Coordinates.isValid(12.9716, 77.5946));
        assertTrue(Coordinates.isValid(0.0, 0.0));
        assertTrue(Coordinates.isValid(-90.0, -180.0));
        assertTrue(Coordinates.isValid(90.0, 180.0));

        assertFalse(Coordinates.isValid(null, 77.0));
        assertFalse(Coordinates.isValid(12.0, null));
        assertFalse(Coordinates.isValid(91.0, 50.0));
        assertFalse(Coordinates.isValid(-91.0, 50.0));
        assertFalse(Coordinates.isValid(10.0, 181.0));
        assertFalse(Coordinates.isValid(10.0, -181.0));
    }

    @Test
    void uploadMap_pdf_success() {
        byte[] pdfBytes = "%PDF-1.4 valid dummy test content".getBytes();
        MockMultipartFile file = new MockMultipartFile(
                "file", "floorplan.pdf", "application/pdf", pdfBytes
        );

        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));

        PropertyMapResponse res = service.uploadOrReplaceMap(1L, 10L, Role.OWNER, file);

        assertNotNull(res);
        assertEquals(1L, res.propertyId());
        assertEquals("floorplan.pdf", res.originalFileName());
        assertEquals("application/pdf", res.contentType());
        assertTrue(res.url().contains("/properties/1/map-file"));
        assertNotNull(property.getMapFileName());
        verify(propertyRepository).save(property);
    }

    @Test
    void uploadMap_png_success() {
        // PNG magic bytes: 0x89, 0x50, 0x4E, 0x47
        byte[] pngBytes = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0, 0, 0, 0, 0};
        MockMultipartFile file = new MockMultipartFile(
                "file", "siteplan.png", "image/png", pngBytes
        );

        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));

        PropertyMapResponse res = service.uploadOrReplaceMap(1L, 10L, Role.OWNER, file);

        assertNotNull(res);
        assertEquals("siteplan.png", res.originalFileName());
        assertEquals("image/png", res.contentType());
        verify(propertyRepository).save(property);
    }

    @Test
    void uploadMap_rejectsNonOwner() {
        byte[] pdfBytes = "%PDF-1.4 dummy".getBytes();
        MockMultipartFile file = new MockMultipartFile("file", "plan.pdf", "application/pdf", pdfBytes);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                service.uploadOrReplaceMap(1L, 999L, Role.OWNER, file)
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void uploadMap_rejectsCorruptedFileWithMismatchSignature() {
        // Declared as pdf but contains plain invalid bytes
        byte[] badBytes = "not-a-pdf-header".getBytes();
        MockMultipartFile file = new MockMultipartFile("file", "plan.pdf", "application/pdf", badBytes);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                service.uploadOrReplaceMap(1L, 10L, Role.OWNER, file)
        );
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
    }

    @Test
    void removeMap_clearsEntityFields() {
        property.setMapFileName("test-stored.pdf");
        property.setMapOriginalFileName("orig.pdf");
        property.setMapContentType("application/pdf");
        property.setMapFileSize(1024L);

        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));

        service.removeMap(1L, 10L, Role.OWNER);

        assertNull(property.getMapFileName());
        assertNull(property.getMapOriginalFileName());
        verify(propertyRepository).save(property);
    }

    @Test
    void loadMapFile_readPermissions_ownerAllowed() {
        byte[] pdfBytes = "%PDF-1.4 test".getBytes();
        MockMultipartFile file = new MockMultipartFile("file", "plan.pdf", "application/pdf", pdfBytes);
        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));
        service.uploadOrReplaceMap(1L, 10L, Role.OWNER, file);

        Resource res = service.loadMapFileResource(1L, 10L, Role.OWNER);
        assertNotNull(res);
        assertTrue(res.exists());
    }

    @Test
    void loadMapFile_readPermissions_managerAssignedAllowed() {
        byte[] pdfBytes = "%PDF-1.4 test".getBytes();
        MockMultipartFile file = new MockMultipartFile("file", "plan.pdf", "application/pdf", pdfBytes);
        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));
        service.uploadOrReplaceMap(1L, 10L, Role.OWNER, file);

        when(propertyManagerRepository.findByPropertyIdAndManagerId(1L, 55L))
                .thenReturn(Optional.of(mock(PropertyManager.class)));

        Resource res = service.loadMapFileResource(1L, 55L, Role.MANAGER);
        assertNotNull(res);
        assertTrue(res.exists());
    }

    @Test
    void loadMapFile_readPermissions_tenantWithLeaseAllowed() {
        byte[] pdfBytes = "%PDF-1.4 test".getBytes();
        MockMultipartFile file = new MockMultipartFile("file", "plan.pdf", "application/pdf", pdfBytes);
        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));
        service.uploadOrReplaceMap(1L, 10L, Role.OWNER, file);

        Unit unit = new Unit();
        unit.setProperty(property);
        Lease lease = new Lease();
        lease.setUnit(unit);

        when(leaseRepository.findByTenantId(77L)).thenReturn(List.of(lease));

        Resource res = service.loadMapFileResource(1L, 77L, Role.TENANT);
        assertNotNull(res);
        assertTrue(res.exists());
    }

    @Test
    void loadMapFile_readPermissions_maintenanceStaffWithAssignmentAllowed() {
        byte[] pdfBytes = "%PDF-1.4 test".getBytes();
        MockMultipartFile file = new MockMultipartFile("file", "plan.pdf", "application/pdf", pdfBytes);
        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));
        service.uploadOrReplaceMap(1L, 10L, Role.OWNER, file);

        Unit unit = new Unit();
        unit.setProperty(property);
        MaintenanceRequest mr = new MaintenanceRequest();
        mr.setUnit(unit);

        when(maintenanceRepository.findByAssignedStaffId(88L)).thenReturn(List.of(mr));

        Resource res = service.loadMapFileResource(1L, 88L, Role.MAINTENANCE_STAFF);
        assertNotNull(res);
        assertTrue(res.exists());
    }

    @Test
    void loadMapFile_readPermissions_unrelatedUserForbidden() {
        byte[] pdfBytes = "%PDF-1.4 test".getBytes();
        MockMultipartFile file = new MockMultipartFile("file", "plan.pdf", "application/pdf", pdfBytes);
        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));
        service.uploadOrReplaceMap(1L, 10L, Role.OWNER, file);

        when(leaseRepository.findByTenantId(99L)).thenReturn(Collections.emptyList());
        when(applicationRepository.findByTenantId(99L)).thenReturn(Collections.emptyList());
        when(unitRepository.findByPropertyId(1L)).thenReturn(Collections.emptyList());

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                service.loadMapFileResource(1L, 99L, Role.TENANT)
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }
}
