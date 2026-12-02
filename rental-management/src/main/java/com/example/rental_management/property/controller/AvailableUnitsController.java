package com.example.rental_management.property.controller;

import com.example.rental_management.property.dto.AvailableUnitResponse;
import com.example.rental_management.property.repository.PropertyImageRepository;
import com.example.rental_management.property.repository.UnitRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Endpoint for browsing eligible vacant units across properties.
 * Returns units with status AVAILABLE or VACANT that do not have an active lease,
 * along with the property's actual uploaded photograph.
 */
@RestController
@RequestMapping("/units")
public class AvailableUnitsController {

    private final UnitRepository unitRepository;
    private final PropertyImageRepository propertyImageRepository;

    public AvailableUnitsController(UnitRepository unitRepository, PropertyImageRepository propertyImageRepository) {
        this.unitRepository = unitRepository;
        this.propertyImageRepository = propertyImageRepository;
    }

    /**
     * GET /units/available — returns all vacant and eligible units across all owners' properties.
     * Includes property context (name, address, type, cover photo).
     */
    @GetMapping("/available")
    @Transactional(readOnly = true)
    public List<AvailableUnitResponse> listAvailableUnits() {
        return unitRepository.findAvailableUnits()
                .stream()
                .map(unit -> {
                    String coverUrl = propertyImageRepository.findByPropertyIdAndIsCoverTrue(unit.getProperty().getId())
                            .map(img -> "/properties/images/" + img.getFileName())
                            .orElse(null);
                    return AvailableUnitResponse.from(unit, coverUrl);
                })
                .toList();
    }
}
