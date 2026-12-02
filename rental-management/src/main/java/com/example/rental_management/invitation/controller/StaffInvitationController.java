package com.example.rental_management.invitation.controller;

import com.example.rental_management.auth.dto.LoginResponse;
import com.example.rental_management.auth.security.SecurityUtil;
import com.example.rental_management.invitation.dto.AcceptInvitationByCodeRequest;
import com.example.rental_management.invitation.dto.AcceptInvitationRequest;
import com.example.rental_management.invitation.dto.CreateInvitationRequest;
import com.example.rental_management.invitation.dto.InvitationResponse;
import com.example.rental_management.invitation.service.StaffInvitationService;
import com.example.rental_management.user.entity.Role;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/invitations")
public class StaffInvitationController {

    private final StaffInvitationService invitationService;

    public StaffInvitationController(StaffInvitationService invitationService) {
        this.invitationService = invitationService;
    }

    /**
     * Issue an invitation to a Manager or Maintenance Staff member.
     * Only accessible by property owners.
     */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public InvitationResponse createInvitation(@Valid @RequestBody CreateInvitationRequest request) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        return invitationService.createInvitation(ownerId, request);
    }

    /**
     * List all staff invitations issued by the current owner.
     */
    @GetMapping
    public List<InvitationResponse> getMyInvitations() {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        return invitationService.getMyInvitations(ownerId);
    }

    /**
     * Revoke a pending staff invitation.
     */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeInvitation(@PathVariable Long id) {
        requireOwner();
        Long ownerId = SecurityUtil.getCurrentUserId();
        invitationService.revokeInvitation(id, ownerId);
    }

    /**
     * Accept a staff invitation using a single-use token.
     * Public endpoint.
     */
    @PostMapping("/accept")
    public LoginResponse acceptInvitation(@Valid @RequestBody AcceptInvitationRequest request) {
        return invitationService.acceptInvitation(request);
    }

    /**
     * Accept a staff invitation using unique invite code + passcode (with email/password or Google ID token).
     * Public endpoint.
     */
    @PostMapping("/accept-by-code")
    public LoginResponse acceptInvitationByCode(@Valid @RequestBody AcceptInvitationByCodeRequest request) {
        return invitationService.acceptInvitationByCode(request);
    }

    /**
     * Lookup an active pending invitation by email so sign-up can display the assigned invite code.
     * Public endpoint.
     */
    @GetMapping("/lookup")
    public Map<String, Object> lookupPendingInvitation(@RequestParam String email) {
        return invitationService.lookupPendingByEmail(email);
    }

    private void requireOwner() {
        Role role = SecurityUtil.getCurrentUserRole();
        if (role != Role.OWNER) {
            throw new AccessDeniedException("Only property owners can manage staff invitations");
        }
    }
}
