package com.example.rental_management.property.service;

import com.example.rental_management.property.dto.PropertyImageResponse;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.PropertyImage;
import com.example.rental_management.property.repository.PropertyImageRepository;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.user.entity.Role;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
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
import java.util.*;

@Service
public class PropertyImageServiceImpl implements PropertyImageService {

    private static final Logger log = LoggerFactory.getLogger(PropertyImageServiceImpl.class);
    private static final long MAX_FILE_SIZE = 10 * 1024 * 1024L; // 10MB
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp",
            "image/gif"
    );
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "webp", "gif"
    );

    private final PropertyImageRepository propertyImageRepository;
    private final PropertyRepository propertyRepository;
    private final PropertyManagerRepository propertyManagerRepository;
    private final Path uploadDir;

    public PropertyImageServiceImpl(
            PropertyImageRepository propertyImageRepository,
            PropertyRepository propertyRepository,
            @Value("${app.upload.dir:./uploads/properties}") String uploadDirPath
    ) {
        this(propertyImageRepository, propertyRepository, null, uploadDirPath);
    }

    @Autowired
    public PropertyImageServiceImpl(
            PropertyImageRepository propertyImageRepository,
            PropertyRepository propertyRepository,
            PropertyManagerRepository propertyManagerRepository,
            @Value("${app.upload.dir:./uploads/properties}") String uploadDirPath
    ) {
        this.propertyImageRepository = propertyImageRepository;
        this.propertyRepository = propertyRepository;
        this.propertyManagerRepository = propertyManagerRepository;
        this.uploadDir = Paths.get(uploadDirPath).toAbsolutePath().normalize();
    }

    @PostConstruct
    public void init() {
        try {
            Files.createDirectories(uploadDir);
            log.info("Initialized property images storage directory at: {}", uploadDir);
        } catch (IOException e) {
            log.error("Failed to create property images storage directory", e);
            throw new RuntimeException("Could not initialize storage directory", e);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<PropertyImageResponse> getImagesForProperty(Long propertyId) {
        return propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(propertyId)
                .stream()
                .map(PropertyImageResponse::from)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PropertyImageResponse> getImagesForPropertyAuthorized(Long propertyId, Long userId, Role role) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found"));
        boolean allowed = property.isPublished()
                || (role == Role.OWNER && property.getOwner().getId().equals(userId))
                || (role == Role.MANAGER && propertyManagerRepository != null
                    && propertyManagerRepository.findByPropertyIdAndManagerId(propertyId, userId).isPresent());
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this property's images");
        }
        return getImagesForProperty(propertyId);
    }

    @Override
    @Transactional
    public PropertyImageResponse uploadImage(Long propertyId, Long ownerId, MultipartFile file, boolean isCover, Integer displayOrder) {
        Property property = verifyOwnership(propertyId, ownerId);
        validateFile(file);

        String originalFilename = StringUtils.cleanPath(Objects.requireNonNullElse(file.getOriginalFilename(), "image.jpg"));
        String extension = getFileExtension(originalFilename);
        String uniqueFileName = UUID.randomUUID().toString() + "_" + sanitizeFileName(originalFilename);

        Path targetLocation = uploadDir.resolve(uniqueFileName).normalize();
        if (!targetLocation.startsWith(uploadDir)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file path traversal");
        }

        byte[] fileBytes;
        try {
            fileBytes = file.getBytes();
        } catch (IOException e) {
            log.error("Failed to read uploaded image bytes: {}", uniqueFileName, e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to read image file");
        }

        // Best-effort local disk cache; DB image_data is the durable source of truth
        try {
            Files.createDirectories(uploadDir);
            Files.write(targetLocation, fileBytes);
        } catch (IOException e) {
            log.warn("Could not write local disk cache for image {}: {}", uniqueFileName, e.getMessage());
        }

        List<PropertyImage> existing = propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(propertyId);
        boolean shouldBeCover = isCover || existing.isEmpty();

        if (shouldBeCover) {
            propertyImageRepository.clearCoverFlags(propertyId);
        }

        int order = displayOrder != null ? displayOrder : existing.size();

        PropertyImage image = new PropertyImage();
        image.setProperty(property);
        image.setFileName(uniqueFileName);
        image.setOriginalFileName(originalFilename);
        image.setContentType(determineContentType(file.getContentType(), extension));
        image.setFileSize((long) fileBytes.length);
        image.setImageData(fileBytes);
        image.setCover(shouldBeCover);
        image.setDisplayOrder(order);

        PropertyImage saved = propertyImageRepository.save(image);
        return PropertyImageResponse.from(saved);
    }

    @Override
    @Transactional
    public List<PropertyImageResponse> uploadImages(Long propertyId, Long ownerId, List<MultipartFile> files, Integer coverIndex) {
        if (files == null || files.isEmpty()) {
            return Collections.emptyList();
        }

        List<PropertyImageResponse> uploaded = new ArrayList<>();
        int existingCount = propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(propertyId).size();

        for (int i = 0; i < files.size(); i++) {
            MultipartFile file = files.get(i);
            boolean isCover = (coverIndex != null && coverIndex == i) || (coverIndex == null && existingCount == 0 && i == 0);
            uploaded.add(uploadImage(propertyId, ownerId, file, isCover, existingCount + i));
        }

        return uploaded;
    }

    @Override
    @Transactional
    public void deleteImage(Long propertyId, Long ownerId, Long imageId) {
        verifyOwnership(propertyId, ownerId);

        PropertyImage image = propertyImageRepository.findByIdAndPropertyId(imageId, propertyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found for property"));

        boolean wasCover = image.isCover();
        String fileName = image.getFileName();

        propertyImageRepository.delete(image);

        // Delete physical file
        try {
            Path filePath = uploadDir.resolve(fileName).normalize();
            if (filePath.startsWith(uploadDir)) {
                Files.deleteIfExists(filePath);
            }
        } catch (IOException e) {
            log.warn("Failed to delete physical file from disk: {}", fileName, e);
        }

        // If the deleted image was cover, assign cover to first remaining image
        if (wasCover) {
            List<PropertyImage> remaining = propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(propertyId);
            if (!remaining.isEmpty()) {
                PropertyImage newCover = remaining.get(0);
                newCover.setCover(true);
                propertyImageRepository.save(newCover);
            }
        }
    }

    @Override
    @Transactional
    public PropertyImageResponse setCoverImage(Long propertyId, Long ownerId, Long imageId) {
        verifyOwnership(propertyId, ownerId);

        PropertyImage targetImage = propertyImageRepository.findByIdAndPropertyId(imageId, propertyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found for property"));

        propertyImageRepository.clearCoverFlags(propertyId);
        targetImage.setCover(true);
        PropertyImage updated = propertyImageRepository.save(targetImage);
        return PropertyImageResponse.from(updated);
    }

    @Override
    @Transactional
    public void reorderImages(Long propertyId, Long ownerId, List<Long> imageIds) {
        verifyOwnership(propertyId, ownerId);

        if (imageIds == null || imageIds.isEmpty()) return;

        List<PropertyImage> images = propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(propertyId);
        Map<Long, PropertyImage> imageMap = new HashMap<>();
        for (PropertyImage img : images) {
            imageMap.put(img.getId(), img);
        }

        for (int order = 0; order < imageIds.size(); order++) {
            Long imgId = imageIds.get(order);
            PropertyImage img = imageMap.get(imgId);
            if (img != null) {
                img.setDisplayOrder(order);
                propertyImageRepository.save(img);
            }
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Resource loadImageAsResource(String fileName) {
        if (fileName.contains("..") || fileName.contains("/") || fileName.contains("\\")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file name");
        }

        Optional<PropertyImage> dbImage = propertyImageRepository.findByFileName(fileName);
        if (dbImage.isPresent() && dbImage.get().getImageData() != null && dbImage.get().getImageData().length > 0) {
            return new ByteArrayResource(dbImage.get().getImageData());
        }

        try {
            Path filePath = uploadDir.resolve(fileName).normalize();
            if (!filePath.startsWith(uploadDir)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file path traversal");
            }

            Resource resource = new UrlResource(filePath.toUri());
            if (resource.exists() && resource.isReadable()) {
                return resource;
            } else {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
            }
        } catch (MalformedURLException e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
        }
    }

    @Override
    @Transactional(readOnly = true)
    public String getContentType(String fileName) {
        Optional<PropertyImage> dbImage = propertyImageRepository.findByFileName(fileName);
        if (dbImage.isPresent() && dbImage.get().getContentType() != null && !dbImage.get().getContentType().isBlank()) {
            return dbImage.get().getContentType();
        }
        String ext = getFileExtension(fileName).toLowerCase();
        return switch (ext) {
            case "png" -> "image/png";
            case "webp" -> "image/webp";
            case "gif" -> "image/gif";
            default -> "image/jpeg";
        };
    }

    @Override
    @Transactional
    public void deleteImagesForProperty(Long propertyId) {
        List<PropertyImage> images = propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(propertyId);
        for (PropertyImage img : images) {
            try {
                Path filePath = uploadDir.resolve(img.getFileName()).normalize();
                if (filePath.startsWith(uploadDir)) {
                    Files.deleteIfExists(filePath);
                }
            } catch (IOException e) {
                log.warn("Could not delete image file {}", img.getFileName(), e);
            }
        }
        propertyImageRepository.deleteByPropertyId(propertyId);
    }

    @Override
    @Transactional
    public void deleteImagesForProperty(Long propertyId, Long ownerId) {
        verifyOwnership(propertyId, ownerId);
        deleteImagesForProperty(propertyId);
    }

    private Property verifyOwnership(Long propertyId, Long ownerId) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found"));
        if (!property.getOwner().getId().equals(ownerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this property");
        }
        return property;
    }

    private void validateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot upload an empty file");
        }

        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File size must not exceed 10MB");
        }

        String contentType = file.getContentType();
        String originalFilename = file.getOriginalFilename();
        String extension = getFileExtension(originalFilename).toLowerCase();

        boolean isAllowedType = contentType != null && (
                ALLOWED_CONTENT_TYPES.contains(contentType.toLowerCase()) ||
                contentType.toLowerCase().startsWith("image/")
        );
        boolean isAllowedExt = ALLOWED_EXTENSIONS.contains(extension);

        if (!isAllowedType || !isAllowedExt) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Invalid file type. Only JPEG, PNG, WebP, and GIF images are supported.");
        }
    }

    private String getFileExtension(String filename) {
        if (filename == null || !filename.contains(".")) return "jpg";
        return filename.substring(filename.lastIndexOf('.') + 1);
    }

    private String sanitizeFileName(String filename) {
        return filename.replaceAll("[^a-zA-Z0-9.-]", "_");
    }

    private String determineContentType(String detectedType, String extension) {
        if (detectedType != null && ALLOWED_CONTENT_TYPES.contains(detectedType.toLowerCase())) {
            return detectedType.toLowerCase();
        }
        return switch (extension.toLowerCase()) {
            case "png" -> "image/png";
            case "webp" -> "image/webp";
            case "gif" -> "image/gif";
            default -> "image/jpeg";
        };
    }
}
