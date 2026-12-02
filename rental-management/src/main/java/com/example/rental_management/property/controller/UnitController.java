package com.example.rental_management.property.controller;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.property.dto.UnitRequest;
import com.example.rental_management.property.dto.UnitResponse;
import com.example.rental_management.property.entity.Unit;
import com.example.rental_management.property.service.UnitService;
import com.example.rental_management.user.entity.Role;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/properties/{propertyId}/units")
public class UnitController {
    private final UnitService unitService;

    public UnitController(UnitService unitService) {
        this.unitService = unitService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public UnitResponse createUnit(
            @PathVariable Long propertyId,
            @RequestBody UnitRequest request) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        Unit unit = unitService.createUnit(
                propertyId,
                ownerId,
                request
        );
        return toResponse(unit);
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<UnitResponse> getUnits(
            @PathVariable Long propertyId) {

        Long userId = SecurityUtil.getCurrentUserId();
        Role role = SecurityUtil.getCurrentUserRole();

        return unitService
                .getUnits(propertyId, userId, role)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private UnitResponse toResponse(Unit unit) {
        return new UnitResponse(
                unit.getId(),
                unit.getProperty().getId(),
                unit.getUnitNumber(),
                unit.getUnitType(),
                unit.getMonthlyRent(),
                unit.getStatus(),
                unit.getCreatedAt().toString(),
                unit.getUpdatedAt().toString()
        );
    }

    @PutMapping("/{unitId}")
    @Transactional
    public UnitResponse updateUnit(
            @PathVariable Long propertyId,
            @PathVariable Long unitId,
            @RequestBody UnitRequest request) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        Unit unit = unitService.updateUnit(unitId, ownerId, request);
        return toResponse(unit);
    }

    @DeleteMapping("/{unitId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteUnit(@PathVariable Long unitId) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        unitService.deleteUnit(unitId, ownerId);
    }

    private void requireOwner() {
        if (SecurityUtil.getCurrentUserRole() != Role.OWNER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only property owners can manage units");
        }
    }
}
