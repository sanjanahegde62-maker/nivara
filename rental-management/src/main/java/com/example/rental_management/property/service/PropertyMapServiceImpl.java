package com.example.rental_management.property.service;

import com.example.rental_management.application.repository.ApplicationRepository;
import com.example.rental_management.lease.repository.LeaseRepository;
import com.example.rental_management.maintenance.repository.MaintenanceRepository;
import com.example.rental_management.property.dto.PropertyMapResponse;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.repository.UnitRepository;
import com.example.rental_management.user.entity.Role;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class PropertyMapServiceImpl implements PropertyMapService {

    private static final Logger log = LoggerFactory.getLogger(PropertyMapServiceImpl.class);
    private static final long MAX_FILE_SIZE = 15 * 1024 * 1024L; // 15MB

    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp",
            "application/pdf"
    );

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "webp", "pdf"
    );

    private final PropertyRepository propertyRepository;
    private final PropertyManagerRepository propertyManagerRepository;
    private final LeaseRepository leaseRepository;
    private final ApplicationRepository applicationRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final UnitRepository unitRepository;
    private final Path uploadDir;

    public PropertyMapServiceImpl(
            PropertyRepository propertyRepository,
            PropertyManagerRepository propertyManagerRepository,
            LeaseRepository leaseRepository,
            ApplicationRepository applicationRepository,
            MaintenanceRepository maintenanceRepository,
            UnitRepository unitRepository,
            @Value("${app.upload.property-maps.dir:./uploads/property-maps}") String uploadDirPath
    ) {
        this.propertyRepository = propertyRepository;
        this.propertyManagerRepository = propertyManagerRepository;
        this.leaseRepository = leaseRepository;
        this.applicationRepository = applicationRepository;
        this.maintenanceRepository = maintenanceRepository;
        this.unitRepository = unitRepository;
        this.uploadDir = Paths.get(uploadDirPath).toAbsolutePath().normalize();
    }

    @PostConstruct
    public void init() {
        try {
            Files.createDirectories(uploadDir);
            log.info("Initialized property map storage directory at: {}", uploadDir);
        } catch (IOException e) {
            log.error("Failed to create property map storage directory", e);
            throw new RuntimeException("Could not initialize property map storage directory", e);
        }
    }

    @Override
    @Transactional
    public PropertyMapResponse uploadOrReplaceMap(Long propertyId, Long currentUserId, Role role, MultipartFile file) {
        if (role != Role.OWNER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only property owners can upload or replace property maps");
        }

        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found"));

        if (!property.getOwner().getId().equals(currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this property");
        }

        validateMapFile(file);

        String originalFilename = StringUtils.cleanPath(Objects.requireNonNullElse(file.getOriginalFilename(), "property-map"));
        String extension = getFileExtension(originalFilename);
        String uniqueFileName = UUID.randomUUID().toString() + "_" + sanitizeFileName(originalFilename);

        Path targetLocation = uploadDir.resolve(uniqueFileName).normalize();
        if (!targetLocation.startsWith(uploadDir)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file path traversal");
        }

        byte[] mapBytes;
        try {
            mapBytes = file.getBytes();
        } catch (IOException e) {
            log.error("Failed to read map file bytes: {}", uniqueFileName, e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to read map file");
        }

        // Best-effort local disk cache; DB map_data is the durable source of truth
        try {
            Files.createDirectories(uploadDir);
            Files.write(targetLocation, mapBytes);
        } catch (IOException e) {
            log.warn("Could not write local disk cache for map {}: {}", uniqueFileName, e.getMessage());
        }

        String oldFileName = property.getMapFileName();

        // Update entity with new file metadata and binary payload
        property.setMapFileName(uniqueFileName);
        property.setMapOriginalFileName(originalFilename);
        property.setMapContentType(file.getContentType() != null ? file.getContentType() : getFallbackContentType(extension));
        property.setMapFileSize((long) mapBytes.length);
        property.setMapData(mapBytes);
        property.setMapUploadedAt(LocalDateTime.now());
        propertyRepository.save(property);

        // Clean up old file if present
        if (oldFileName != null && !oldFileName.isBlank()) {
            deleteFileFromDisk(oldFileName);
        }

        log.info("Owner {} successfully uploaded property map '{}' for property {}", currentUserId, uniqueFileName, propertyId);

        return new PropertyMapResponse(
                property.getId(),
                property.getMapFileName(),
                property.getMapOriginalFileName(),
                property.getMapContentType(),
                property.getMapFileSize(),
                property.getMapUploadedAt(),
                "/properties/" + property.getId() + "/map-file"
        );
    }

    @Override
    @Transactional
    public void removeMap(Long propertyId, Long currentUserId, Role role) {
        if (role != Role.OWNER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only property owners can remove property maps");
        }

        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found"));

        if (!property.getOwner().getId().equals(currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this property");
        }

        String existingFileName = property.getMapFileName();
        property.setMapFileName(null);
        property.setMapOriginalFileName(null);
        property.setMapContentType(null);
        property.setMapFileSize(null);
        property.setMapData(null);
        property.setMapUploadedAt(null);
        propertyRepository.save(property);

        if (existingFileName != null && !existingFileName.isBlank()) {
            deleteFileFromDisk(existingFileName);
        }

        log.info("Owner {} removed property map for property {}", currentUserId, propertyId);
    }

    @Override
    @Transactional(readOnly = true)
    public Property getPropertyWithReadAccess(Long propertyId, Long currentUserId, Role role) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found"));

        verifyReadAccess(property, currentUserId, role);
        return property;
    }

    @Override
    @Transactional(readOnly = true)
    public Resource loadMapFileResource(Long propertyId, Long currentUserId, Role role) {
        Property property = getPropertyWithReadAccess(propertyId, currentUserId, role);

        String fileName = property.getMapFileName();
        if (fileName == null || fileName.isBlank()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No map document uploaded for this property");
        }

        if (property.getMapData() != null && property.getMapData().length > 0) {
            return new ByteArrayResource(property.getMapData());
        }

        Path filePath = uploadDir.resolve(fileName).normalize();
        if (!filePath.startsWith(uploadDir)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file path traversal");
        }

        try {
            Resource resource = new UrlResource(filePath.toUri());
            if (resource.exists() && resource.isReadable()) {
                return resource;
            } else {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Map file not found on server");
            }
        } catch (MalformedURLException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error resolving map file");
        }
    }

    private void verifyReadAccess(Property property, Long userId, Role role) {
        Long propertyId = property.getId();

        if (role == Role.OWNER) {
            if (!property.getOwner().getId().equals(userId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this property");
            }
            return;
        }

        if (role == Role.MANAGER) {
            boolean assigned = propertyManagerRepository.findByPropertyIdAndManagerId(propertyId, userId).isPresent();
            if (!assigned) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not assigned to manage this property");
            }
            return;
        }

        if (role == Role.TENANT) {
            // Check active/historical lease
            boolean hasLease = leaseRepository.findByTenantId(userId).stream()
                    .anyMatch(l -> l.getUnit().getProperty().getId().equals(propertyId));
            if (hasLease) return;

            // Check applications
            boolean hasApplication = applicationRepository.findByTenantId(userId).stream()
                    .anyMatch(a -> a.getUnit().getProperty().getId().equals(propertyId));
            if (hasApplication) return;

            // Check if property has any available units open for rent
            boolean hasAvailableUnits = unitRepository.findByPropertyId(propertyId).stream()
                    .anyMatch(u -> "AVAILABLE".equalsIgnoreCase(u.getStatus()) || "VACANT".equalsIgnoreCase(u.getStatus()));
            if (hasAvailableUnits) return;

            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have permission to view this property's map");
        }

        if (role == Role.MAINTENANCE_STAFF) {
            boolean hasAssignment = maintenanceRepository.findByAssignedStaffId(userId).stream()
                    .anyMatch(mr -> mr.getUnit().getProperty().getId().equals(propertyId));
            if (!hasAssignment) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have maintenance assignments at this property");
            }
            return;
        }

        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
    }

    private void validateMapFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Map file cannot be empty");
        }

        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File size exceeds the 15MB limit");
        }

        String originalFilename = file.getOriginalFilename();
        if (originalFilename == null || originalFilename.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file name");
        }

        String extension = getFileExtension(originalFilename);
        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported file format. Please upload a PNG, JPG, JPEG, WebP, or PDF document.");
        }

        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()) {
            String lowerType = contentType.toLowerCase();
            if (!ALLOWED_CONTENT_TYPES.contains(lowerType)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Unsupported MIME type: " + contentType + ". Allowed types: PNG, JPEG, WebP, PDF.");
            }
        }

        // Verify magic bytes header
        verifyMagicBytes(file, extension);
    }

    private void verifyMagicBytes(MultipartFile file, String extension) {
        byte[] header = new byte[16];
        try (InputStream is = file.getInputStream()) {
            int read = is.read(header);
            if (read < 4) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File is too small or corrupted");
            }

            if ("pdf".equals(extension)) {
                // PDF signature: %PDF-
                if (header[0] != 0x25 || header[1] != 0x50 || header[2] != 0x44 || header[3] != 0x46) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File contents do not match PDF signature");
                }
            } else if ("png".equals(extension)) {
                // PNG signature: \x89PNG
                if ((header[0] & 0xFF) != 0x89 || header[1] != 0x50 || header[2] != 0x4E || header[3] != 0x47) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File contents do not match PNG signature");
                }
            } else if ("jpg".equals(extension) || "jpeg".equals(extension)) {
                // JPEG signature: 0xFF, 0xD8, 0xFF
                if ((header[0] & 0xFF) != 0xFF || (header[1] & 0xFF) != 0xD8 || (header[2] & 0xFF) != 0xFF) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File contents do not match JPEG signature");
                }
            } else if ("webp".equals(extension)) {
                // WEBP starts with RIFF
                if (header[0] != 'R' || header[1] != 'I' || header[2] != 'F' || header[3] != 'F') {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File contents do not match WebP signature");
                }
            }
        } catch (IOException e) {
            log.error("Failed to inspect file magic bytes", e);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Could not verify file contents");
        }
    }

    private void deleteFileFromDisk(String fileName) {
        try {
            Path target = uploadDir.resolve(fileName).normalize();
            if (target.startsWith(uploadDir)) {
                Files.deleteIfExists(target);
                log.info("Deleted property map file: {}", fileName);
            }
        } catch (IOException e) {
            log.warn("Failed to delete property map file from disk: {}", fileName, e);
        }
    }

    private String getFileExtension(String filename) {
        int dotIndex = filename.lastIndexOf('.');
        if (dotIndex > 0 && dotIndex < filename.length() - 1) {
            return filename.substring(dotIndex + 1).toLowerCase();
        }
        return "";
    }

    private String sanitizeFileName(String filename) {
        return filename.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private String getFallbackContentType(String extension) {
        return switch (extension) {
            case "pdf" -> "application/pdf";
            case "png" -> "image/png";
            case "webp" -> "image/webp";
            default -> "image/jpeg";
        };
    }
}
