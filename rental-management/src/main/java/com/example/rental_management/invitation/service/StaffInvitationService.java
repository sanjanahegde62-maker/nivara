package com.example.rental_management.invitation.service;

import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.example.rental_management.auth.dto.LoginResponse;
import com.example.rental_management.auth.security.TokenUtil;
import com.example.rental_management.auth.service.GoogleAuthService;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.invitation.dto.AcceptInvitationByCodeRequest;
import com.example.rental_management.invitation.dto.AcceptInvitationRequest;
import com.example.rental_management.invitation.dto.CreateInvitationRequest;
import com.example.rental_management.invitation.dto.InvitationResponse;
import com.example.rental_management.invitation.entity.StaffInvitation;
import com.example.rental_management.invitation.repository.StaffInvitationRepository;
import com.example.rental_management.property.entity.Property;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.property.service.PropertyManagerService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
public class StaffInvitationService {

    private static final Logger log = LoggerFactory.getLogger(StaffInvitationService.class);
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final StaffInvitationRepository invitationRepository;
    private final PropertyRepository propertyRepository;
    private final UserRepository userRepository;
    private final PropertyManagerService propertyManagerService;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final GoogleAuthService googleAuthService;

    public StaffInvitationService(
            StaffInvitationRepository invitationRepository,
            PropertyRepository propertyRepository,
            UserRepository userRepository,
            PropertyManagerService propertyManagerService,
            PasswordEncoder passwordEncoder,
            JwtService jwtService) {
        this(invitationRepository, propertyRepository, userRepository, propertyManagerService,
                passwordEncoder, jwtService, null);
    }

    @Autowired
    public StaffInvitationService(
            StaffInvitationRepository invitationRepository,
            PropertyRepository propertyRepository,
            UserRepository userRepository,
            PropertyManagerService propertyManagerService,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            GoogleAuthService googleAuthService) {
        this.invitationRepository = invitationRepository;
        this.propertyRepository = propertyRepository;
        this.userRepository = userRepository;
        this.propertyManagerService = propertyManagerService;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.googleAuthService = googleAuthService;
    }

    @Transactional
    public InvitationResponse createInvitation(Long ownerId, CreateInvitationRequest req) {
        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new IllegalArgumentException("Owner user not found"));

        if (owner.getRole() != Role.OWNER && !owner.getRoles().contains(Role.OWNER)) {
            throw new AccessDeniedException("Only property owners can invite staff");
        }

        Role targetRole = req.role();
        if (targetRole != Role.MANAGER && targetRole != Role.MAINTENANCE_STAFF) {
            throw new IllegalArgumentException("Invitations can only be issued for MANAGER or MAINTENANCE_STAFF roles");
        }

        Property property = null;
        if (targetRole == Role.MANAGER) {
            if (req.propertyId() == null) {
                throw new IllegalArgumentException("A property must be specified when inviting a Property Manager");
            }
            property = propertyRepository.findByIdAndOwnerId(req.propertyId(), ownerId)
                    .orElseThrow(() -> new IllegalArgumentException("Property not found or does not belong to this owner"));
        } else if (req.propertyId() != null) {
            property = propertyRepository.findByIdAndOwnerId(req.propertyId(), ownerId)
                    .orElseThrow(() -> new IllegalArgumentException("Property not found or does not belong to this owner"));
        }

        String normalizedEmail = req.email().trim().toLowerCase(Locale.ROOT);
        String rawToken = TokenUtil.generateSecureToken();
        String tokenHash = TokenUtil.hashToken(rawToken);
        String inviteCode = generateUniqueInviteCode();
        String rawPasscode = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));

        StaffInvitation invitation = new StaffInvitation();
        invitation.setEmail(normalizedEmail);
        invitation.setRole(targetRole);
        invitation.setProperty(property);
        invitation.setInvitedBy(owner);
        invitation.setTokenHash(tokenHash);
        invitation.setInviteCode(inviteCode);
        invitation.setPasscodeHash(passwordEncoder.encode(rawPasscode));
        invitation.setExpiresAt(LocalDateTime.now().plusHours(72)); // 72-hour validity
        invitation.setCreatedAt(LocalDateTime.now());

        StaffInvitation saved = invitationRepository.save(invitation);
        log.info("AUDIT: Owner id={} created invitation id={} code={} for email={} with role={} for property={}",
                ownerId, saved.getId(), inviteCode, normalizedEmail, targetRole, property != null ? property.getId() : "ALL");

        return InvitationResponse.from(saved, rawToken, rawPasscode);
    }

    @Transactional(readOnly = true)
    public List<InvitationResponse> getMyInvitations(Long ownerId) {
        return invitationRepository.findByInvitedByIdOrderByCreatedAtDesc(ownerId)
                .stream()
                .map(inv -> InvitationResponse.from(inv, null))
                .toList();
    }

    @Transactional
    public LoginResponse acceptInvitation(AcceptInvitationRequest req) {
        String tokenHash = TokenUtil.hashToken(req.token());
        StaffInvitation invitation = invitationRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or unrecognized invitation token"));

        if (invitation.isUsed()) {
            throw new IllegalArgumentException("This invitation has already been used");
        }

        if (invitation.isExpired()) {
            throw new IllegalArgumentException("This invitation has expired. Please request a new invitation from the property owner.");
        }

        String normalizedEmail = invitation.getEmail();
        Optional<User> optionalUser = userRepository.findByEmailIgnoreCase(normalizedEmail);

        User user;
        if (optionalUser.isPresent()) {
            user = optionalUser.get();
            if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
                throw new IllegalArgumentException("User account is not active");
            }
            if (user.getPasswordHash() != null) {
                if (req.password() == null || !passwordEncoder.matches(req.password(), user.getPasswordHash())) {
                    throw new AccessDeniedException("Existing account password verification failed");
                }
            } else {
                throw new AccessDeniedException("Existing Google-only account must verify identity via Google Sign-In to accept this invitation");
            }
            if (invitationRepository.markUsedAtomically(invitation.getId(), LocalDateTime.now()) != 1) {
                throw new IllegalStateException("This invitation has already been used");
            }
            user.getRoles().add(invitation.getRole());
            user.setRole(invitation.getRole());
            user.setEmailVerified(true);
            user.setUpdatedAt(LocalDateTime.now());
            user = userRepository.save(user);
            log.info("AUDIT: Existing user id={} (email={}) accepted invitation and was assigned role={}",
                    user.getId(), user.getEmail(), invitation.getRole());
        } else {
            if (req.password() == null || req.password().length() < 8) {
                throw new IllegalArgumentException("Password must be at least 8 characters");
            }
            if (invitationRepository.markUsedAtomically(invitation.getId(), LocalDateTime.now()) != 1) {
                throw new IllegalStateException("This invitation has already been used");
            }
            user = new User();
            user.setName(req.name().trim());
            user.setEmail(normalizedEmail);
            user.setPasswordHash(passwordEncoder.encode(req.password()));
            user.setPhone(req.phone() != null ? req.phone().trim() : null);
            user.setRole(invitation.getRole());
            user.getRoles().add(invitation.getRole());
            user.setStatus("ACTIVE");
            user.setEmailVerified(true);
            user.setAuthProvider("LOCAL");
            LocalDateTime now = LocalDateTime.now();
            user.setCreatedAt(now);
            user.setUpdatedAt(now);
            user = userRepository.save(user);
            log.info("AUDIT: Provisioned new user id={} (email={}) via accepted invitation with role={}",
                    user.getId(), user.getEmail(), invitation.getRole());
        }

        // If manager and property specified, associate manager to property
        if (invitation.getRole() == Role.MANAGER && invitation.getProperty() != null) {
            try {
                propertyManagerService.assignManager(
                        invitation.getProperty().getId(),
                        invitation.getInvitedBy().getId(),
                        user.getId()
                );
                log.info("AUDIT: Assigned newly invited manager id={} to property id={}",
                        user.getId(), invitation.getProperty().getId());
            } catch (Exception ex) {
                log.warn("Manager assignment note: {}", ex.getMessage());
            }
        }

        String jwtToken = jwtService.generateToken(user);
        return new LoginResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                jwtToken,
                Set.copyOf(user.getRoles()),
                user.isEmailVerified(),
                user.getAuthProvider() != null ? user.getAuthProvider() : "LOCAL"
        );
    }

    @Transactional
    public void revokeInvitation(Long invitationId, Long ownerId) {
        StaffInvitation invitation = invitationRepository.findById(invitationId)
                .orElseThrow(() -> new IllegalArgumentException("Invitation not found"));

        if (!invitation.getInvitedBy().getId().equals(ownerId)) {
            throw new AccessDeniedException("You are not authorized to revoke this invitation");
        }

        if (invitation.isUsed()) {
            throw new IllegalStateException("Cannot revoke an invitation that has already been accepted");
        }

        invitationRepository.delete(invitation);
        log.info("AUDIT: Owner id={} revoked invitation id={}", ownerId, invitationId);
    }

    @Transactional
    public LoginResponse acceptInvitationByCode(AcceptInvitationByCodeRequest req) {
        String normalizedCode = req.inviteCode().trim().toUpperCase(Locale.ROOT);
        StaffInvitation invitation = invitationRepository.findByInviteCodeIgnoreCase(normalizedCode)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or unrecognized invite code"));

        if (invitation.isUsed()) {
            throw new IllegalArgumentException("This invitation code has already been used");
        }
        if (invitation.isExpired()) {
            throw new IllegalArgumentException("This invitation code has expired. Please request a new one from the property owner.");
        }
        if (invitation.getPasscodeHash() == null || invitation.getPasscodeHash().isBlank()) {
            throw new AccessDeniedException("This invitation requires token-link verification or must be re-issued with a passcode");
        }
        if (req.passcode() == null || !passwordEncoder.matches(req.passcode().trim(), invitation.getPasscodeHash())) {
            throw new AccessDeniedException("Invalid invitation passcode");
        }

        boolean isGoogle = req.idToken() != null && !req.idToken().isBlank();
        String targetEmail;
        String googleId = null;
        String googleName = null;

        if (isGoogle) {
            if (googleAuthService == null) {
                throw new IllegalStateException("Google authentication is not configured");
            }
            GoogleUserInfo googleUser = googleAuthService.verifyToken(req.idToken());
            if (!googleUser.emailVerified() || googleUser.email() == null || googleUser.email().isBlank()) {
                throw new IllegalArgumentException("Google account must have a verified email address");
            }
            targetEmail = googleUser.email().trim().toLowerCase(Locale.ROOT);
            googleId = googleUser.googleId();
            googleName = googleUser.name();
            if (!targetEmail.equalsIgnoreCase(invitation.getEmail())) {
                throw new IllegalArgumentException("This Google account email does not match the invited email (" + invitation.getEmail() + ")");
            }
        } else {
            if (req.email() == null || req.email().isBlank()) {
                throw new IllegalArgumentException("Email is required");
            }
            targetEmail = req.email().trim().toLowerCase(Locale.ROOT);
            if (!targetEmail.equalsIgnoreCase(invitation.getEmail())) {
                throw new IllegalArgumentException("Email does not match the invited email address");
            }
        }

        Optional<User> optionalUser = userRepository.findByEmailIgnoreCase(targetEmail);
        User user;
        if (optionalUser.isPresent()) {
            user = optionalUser.get();
            if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
                throw new IllegalArgumentException("User account is not active");
            }
            if (isGoogle) {
                if (!user.isEmailVerified() && user.getPasswordHash() != null) {
                    user.setPasswordHash(null);
                    user.setAuthProvider("GOOGLE");
                }
                if (user.getGoogleId() == null || user.getGoogleId().isBlank()) {
                    user.setGoogleId(googleId);
                    if ("LOCAL".equalsIgnoreCase(user.getAuthProvider())) {
                        user.setAuthProvider("BOTH");
                    }
                } else if (!user.getGoogleId().equals(googleId)) {
                    throw new AccessDeniedException("Google account does not match the linked identity for this user");
                }
            } else {
                if (user.getPasswordHash() != null) {
                    if (req.password() == null || !passwordEncoder.matches(req.password(), user.getPasswordHash())) {
                        throw new AccessDeniedException("Existing account password verification failed");
                    }
                } else {
                    throw new AccessDeniedException("Existing Google-only account must verify identity via Google Sign-In");
                }
            }
            if (invitationRepository.markUsedAtomically(invitation.getId(), LocalDateTime.now()) != 1) {
                throw new IllegalStateException("This invitation code has already been used");
            }
            user.getRoles().add(invitation.getRole());
            user.setRole(invitation.getRole());
            user.setEmailVerified(true);
            user.setUpdatedAt(LocalDateTime.now());
            user = userRepository.save(user);
        } else {
            if (!isGoogle && (req.password() == null || req.password().length() < 8)) {
                throw new IllegalArgumentException("Password must be at least 8 characters");
            }
            if (invitationRepository.markUsedAtomically(invitation.getId(), LocalDateTime.now()) != 1) {
                throw new IllegalStateException("This invitation code has already been used");
            }
            user = new User();
            String resolvedName = isGoogle
                    ? (googleName != null && !googleName.isBlank() ? googleName.trim() : targetEmail.split("@")[0])
                    : (req.name() != null && !req.name().isBlank() ? req.name().trim() : targetEmail.split("@")[0]);
            user.setName(resolvedName);
            user.setEmail(targetEmail);
            if (!isGoogle) {
                user.setPasswordHash(passwordEncoder.encode(req.password()));
            } else {
                user.setGoogleId(googleId);
            }
            user.setPhone(req.phone() != null ? req.phone().trim() : null);
            user.setRole(invitation.getRole());
            user.getRoles().add(invitation.getRole());
            user.setStatus("ACTIVE");
            user.setEmailVerified(true);
            user.setAuthProvider(isGoogle ? "GOOGLE" : "LOCAL");
            LocalDateTime now = LocalDateTime.now();
            user.setCreatedAt(now);
            user.setUpdatedAt(now);
            user = userRepository.save(user);
        }

        if (invitation.getRole() == Role.MANAGER && invitation.getProperty() != null) {
            try {
                propertyManagerService.assignManager(
                        invitation.getProperty().getId(),
                        invitation.getInvitedBy().getId(),
                        user.getId()
                );
            } catch (Exception ex) {
                log.warn("Manager assignment note: {}", ex.getMessage());
            }
        }

        String jwtToken = jwtService.generateToken(user);
        return new LoginResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                jwtToken,
                Set.copyOf(user.getRoles()),
                user.isEmailVerified(),
                user.getAuthProvider() != null ? user.getAuthProvider() : "LOCAL"
        );
    }

    @Transactional(readOnly = true)
    public java.util.Map<String, Object> lookupPendingByEmail(String email) {
        if (email == null || email.isBlank()) {
            return java.util.Map.of("found", false);
        }
        String normalized = email.trim().toLowerCase(Locale.ROOT);
        Optional<StaffInvitation> opt = invitationRepository
                .findFirstByEmailIgnoreCaseAndUsedAtIsNullOrderByCreatedAtDesc(normalized);
        if (opt.isEmpty() || opt.get().isExpired()) {
            return java.util.Map.of("found", false);
        }
        StaffInvitation inv = opt.get();
        java.util.Map<String, Object> result = new java.util.LinkedHashMap<>();
        result.put("found", true);
        result.put("inviteCode", inv.getInviteCode());
        result.put("role", inv.getRole().name());
        result.put("propertyName", inv.getProperty() != null ? inv.getProperty().getName() : "All Properties");
        return result;
    }

    @Transactional
    public java.util.Map<String, Object> lookupByToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return java.util.Map.of("found", false);
        }
        String tokenHash = TokenUtil.hashToken(rawToken.trim());
        Optional<StaffInvitation> opt = invitationRepository.findByTokenHash(tokenHash);
        if (opt.isEmpty()) {
            return java.util.Map.of("found", false);
        }
        StaffInvitation inv = opt.get();
        if (inv.getInviteCode() == null || inv.getInviteCode().isBlank()) {
            inv.setInviteCode(generateUniqueInviteCode());
            inv = invitationRepository.save(inv);
        }
        java.util.Map<String, Object> result = new java.util.LinkedHashMap<>();
        result.put("found", true);
        result.put("inviteCode", inv.getInviteCode());
        result.put("email", inv.getEmail());
        result.put("role", inv.getRole().name());
        result.put("propertyName", inv.getProperty() != null ? inv.getProperty().getName() : "All Properties");
        result.put("used", inv.isUsed());
        result.put("expired", inv.isExpired());
        return result;
    }

    private String generateUniqueInviteCode() {
        for (int attempt = 0; attempt < 15; attempt++) {
            StringBuilder sb = new StringBuilder("NIV-");
            for (int i = 0; i < 4; i++) {
                sb.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            }
            sb.append('-');
            for (int i = 0; i < 4; i++) {
                sb.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (!invitationRepository.existsByInviteCode(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Could not generate a unique invite code");
    }
}
