package com.example.rental_management.property;

import com.example.rental_management.property.dto.PropertyImageResponse;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.PropertyImage;
import com.example.rental_management.property.repository.PropertyImageRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.service.PropertyImageServiceImpl;
import com.example.rental_management.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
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

class PropertyImageServiceTest {

    private PropertyImageRepository propertyImageRepository;
    private PropertyRepository propertyRepository;
    private PropertyImageServiceImpl service;

    @TempDir
    Path tempUploadDir;

    private Property property;
    private User owner;

    @BeforeEach
    void setUp() {
        propertyImageRepository = mock(PropertyImageRepository.class);
        propertyRepository = mock(PropertyRepository.class);
        service = new PropertyImageServiceImpl(propertyImageRepository, propertyRepository, tempUploadDir.toString());
        service.init();

        owner = new User();
        owner.setId(10L);

        property = new Property();
        property.setId(1L);
        property.setOwner(owner);
        property.setName("Test Apartment");

        when(propertyRepository.findById(1L)).thenReturn(Optional.of(property));
    }

    @Test
    void uploadImage_success_setsFirstAsCover() {
        when(propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(1L))
                .thenReturn(Collections.emptyList());
        when(propertyImageRepository.save(any(PropertyImage.class)))
                .thenAnswer(inv -> {
                    PropertyImage img = inv.getArgument(0);
                    img.setId(100L);
                    return img;
                });

        MockMultipartFile file = new MockMultipartFile(
                "files", "photo.jpg", "image/jpeg", "image-content".getBytes()
        );

        PropertyImageResponse res = service.uploadImage(1L, 10L, file, false, 0);

        assertNotNull(res);
        assertEquals(100L, res.id());
        assertTrue(res.isCover()); // First image defaults to cover
        verify(propertyImageRepository).save(any(PropertyImage.class));
    }

    @Test
    void uploadImage_rejectsNonOwner() {
        MockMultipartFile file = new MockMultipartFile(
                "files", "photo.jpg", "image/jpeg", "content".getBytes()
        );

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                service.uploadImage(1L, 999L, file, false, 0)
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void uploadImage_rejectsInvalidFileType() {
        MockMultipartFile pdfFile = new MockMultipartFile(
                "files", "document.pdf", "application/pdf", "pdf-data".getBytes()
        );

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                service.uploadImage(1L, 10L, pdfFile, false, 0)
        );
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
    }

    @Test
    void uploadImage_rejectsEmptyFile() {
        MockMultipartFile emptyFile = new MockMultipartFile(
                "files", "empty.png", "image/png", new byte[0]
        );

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                service.uploadImage(1L, 10L, emptyFile, false, 0)
        );
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
    }

    @Test
    void setCoverImage_success() {
        PropertyImage img = new PropertyImage();
        img.setId(200L);
        img.setProperty(property);
        img.setFileName("cover.jpg");
        img.setOriginalFileName("original.jpg");
        img.setContentType("image/jpeg");
        img.setFileSize(2048L);
        img.setCover(false);

        when(propertyImageRepository.findByIdAndPropertyId(200L, 1L)).thenReturn(Optional.of(img));
        when(propertyImageRepository.save(any(PropertyImage.class))).thenAnswer(inv -> inv.getArgument(0));

        PropertyImageResponse res = service.setCoverImage(1L, 10L, 200L);

        assertTrue(res.isCover());
        verify(propertyImageRepository).clearCoverFlags(1L);
    }

    @Test
    void deleteImage_reassignsCoverToRemaining() {
        PropertyImage img1 = new PropertyImage();
        img1.setId(101L);
        img1.setProperty(property);
        img1.setFileName("file1.jpg");
        img1.setCover(true);

        PropertyImage img2 = new PropertyImage();
        img2.setId(102L);
        img2.setProperty(property);
        img2.setFileName("file2.jpg");
        img2.setCover(false);

        when(propertyImageRepository.findByIdAndPropertyId(101L, 1L)).thenReturn(Optional.of(img1));
        when(propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(1L))
                .thenReturn(List.of(img2));

        service.deleteImage(1L, 10L, 101L);

        verify(propertyImageRepository).delete(img1);
        ArgumentCaptor<PropertyImage> captor = ArgumentCaptor.forClass(PropertyImage.class);
        verify(propertyImageRepository).save(captor.capture());
        assertTrue(captor.getValue().isCover());
        assertEquals(102L, captor.getValue().getId());
    }

    @Test
    void uploadImage_persistsImageBytesInDatabase() {
        when(propertyImageRepository.findByPropertyIdOrderByDisplayOrderAscIdAsc(1L))
                .thenReturn(Collections.emptyList());
        when(propertyImageRepository.save(any(PropertyImage.class)))
                .thenAnswer(inv -> {
                    PropertyImage img = inv.getArgument(0);
                    img.setId(301L);
                    return img;
                });

        byte[] payload = new byte[]{1, 2, 3, 4, 5, 6};
        MockMultipartFile file = new MockMultipartFile(
                "files", "persisted.jpg", "image/jpeg", payload
        );

        service.uploadImage(1L, 10L, file, false, 0);

        ArgumentCaptor<PropertyImage> captor = ArgumentCaptor.forClass(PropertyImage.class);
        verify(propertyImageRepository).save(captor.capture());
        assertArrayEquals(payload, captor.getValue().getImageData());
        assertEquals((long) payload.length, captor.getValue().getFileSize());
    }

    @Test
    void loadImageAsResource_servesFromDatabaseWhenDiskFileMissing() throws Exception {
        byte[] dbBytes = "db-stored-image-bytes".getBytes();
        PropertyImage img = new PropertyImage();
        img.setId(401L);
        img.setProperty(property);
        img.setFileName("missing-from-disk.jpg");
        img.setOriginalFileName("missing-from-disk.jpg");
        img.setContentType("image/jpeg");
        img.setFileSize((long) dbBytes.length);
        img.setImageData(dbBytes);

        when(propertyImageRepository.findByFileName("missing-from-disk.jpg"))
                .thenReturn(Optional.of(img));

        var resource = service.loadImageAsResource("missing-from-disk.jpg");

        assertNotNull(resource);
        assertTrue(resource.exists());
        assertArrayEquals(dbBytes, resource.getInputStream().readAllBytes());
        assertEquals("image/jpeg", service.getContentType("missing-from-disk.jpg"));
    }
}
