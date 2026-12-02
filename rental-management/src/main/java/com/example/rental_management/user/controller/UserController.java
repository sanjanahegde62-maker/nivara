package com.example.rental_management.user.controller;

import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.invitation.entity.StaffInvitation;
import com.example.rental_management.invitation.repository.StaffInvitationRepository;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.entity.PropertyManager;
import com.example.rental_management.property.repository.PropertyManagerRepository;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.user.dto.UserSummaryResponse;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * User directory endpoints.
 *
 * GET /users?role=ROLE — list active staff/managers scoped to the caller's
 * properties.
 * Accessible by OWNER and MANAGER; used for manager and maintenance staff
 * assignment.
 * Never exposes passwordHash, token, or unrelated platform users.
 */
@RestController
@RequestMapping("/users")
public class UserController {

    private final UserRepository userRepository;
    private final StaffInvitationRepository staffInvitationRepository;
    private final PropertyRepository propertyRepository;
    private final PropertyManagerRepository propertyManagerRepository;

    public UserController(UserRepository userRepository) {
        this(userRepository, null, null, null);
    }

    @Autowired
    public UserController(
            UserRepository userRepository,
            StaffInvitationRepository staffInvitationRepository,
            PropertyRepository propertyRepository,
            PropertyManagerRepository propertyManagerRepository) {
        this.userRepository = userRepository;
        this.staffInvitationRepository = staffInvitationRepository;
        this.propertyRepository = propertyRepository;
        this.propertyManagerRepository = propertyManagerRepository;
    }

    /**
     * Returns a safe summary list of staff/manager users scoped to the caller's
     * organization/properties.
     * Accessible by OWNER and MANAGER only.
     *
     * @param role the role to filter by ("MANAGER" or "MAINTENANCE_STAFF")
     */
    @GetMapping
    public List<UserSummaryResponse> listByRole(@RequestParam String role) {
        Role callerRole = SecurityUtil.getCurrentUserRole();
        Long callerId = SecurityUtil.getCurrentUserId();
        if (callerRole != Role.OWNER && callerRole != Role.MANAGER) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Only owners and managers can browse the staff directory");
        }
        Role parsedRole;
        try {
            parsedRole = Role.valueOf(role.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown role: " + role);
        }
        if (parsedRole != Role.MANAGER && parsedRole != Role.MAINTENANCE_STAFF) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Directory lookup is restricted to MANAGER and MAINTENANCE_STAFF roles");
        }

        Set<String> allowedEmails = new HashSet<>();
        Set<Long> allowedIds = new HashSet<>();

        Set<Long> ownerIds = new HashSet<>();
        if (callerRole == Role.OWNER) {
            ownerIds.add(callerId);
            if (propertyManagerRepository != null && propertyRepository != null) {
                for (Property p : propertyRepository.findByOwnerId(callerId)) {
                    for (PropertyManager pm : propertyManagerRepository.findByPropertyId(p.getId())) {
                        allowedIds.add(pm.getManager().getId());
                    }
                }
            }
        } else if (propertyManagerRepository != null) {
            for (PropertyManager pm : propertyManagerRepository.findByManagerId(callerId)) {
                ownerIds.add(pm.getProperty().getOwner().getId());
                for (PropertyManager peer : propertyManagerRepository.findByPropertyId(pm.getProperty().getId())) {
                    allowedIds.add(peer.getManager().getId());
                }
            }
        }

        if (staffInvitationRepository != null) {
            for (Long oid : ownerIds) {
                for (StaffInvitation inv : staffInvitationRepository.findByInvitedByIdOrderByCreatedAtDesc(oid)) {
                    if (inv.isUsed() && inv.getRole() == parsedRole && inv.getEmail() != null) {
                        allowedEmails.add(inv.getEmail().trim().toLowerCase(Locale.ROOT));
                    }
                }
            }
        }

        Set<User> matched = new HashSet<>(userRepository.findDistinctByRolesContaining(parsedRole));
        matched.addAll(userRepository.findByRole(parsedRole));

        return matched.stream()
                .filter(u -> "ACTIVE".equalsIgnoreCase(u.getStatus()))
                .filter(u -> allowedIds.contains(u.getId())
                        || (u.getEmail() != null
                                && allowedEmails.contains(u.getEmail().trim().toLowerCase(Locale.ROOT))))
                .map(u -> new UserSummaryResponse(u.getId(), u.getName(), u.getEmail(), parsedRole.name()))
                .sorted(Comparator.comparing(UserSummaryResponse::name))
                .toList();
    }
}
