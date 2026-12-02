package com.example.rental_management.onboarding.service;

import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.example.rental_management.auth.security.TokenUtil;
import com.example.rental_management.auth.service.GoogleAuthService;
import com.example.rental_management.onboarding.dto.FirstOwnerSetupRequest;
import com.example.rental_management.onboarding.dto.OnboardingStatusResponse;
import com.example.rental_management.onboarding.dto.OwnerOnboardingResponse;
import com.example.rental_management.onboarding.dto.OwnerOnboardingSubmitRequest;
import com.example.rental_management.onboarding.entity.OwnerOnboardingRequest;
import com.example.rental_management.onboarding.repository.OwnerOnboardingRepository;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class OwnerOnboardingService {

    private static final Logger log = LoggerFactory.getLogger(OwnerOnboardingService.class);

    private final OwnerOnboardingRepository onboardingRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ReentrantLock bootstrapLock = new ReentrantLock();

    @Autowired(required = false)
    private GoogleAuthService googleAuthService;

    @Value("${app.admin.bootstrap-enabled:false}")
    private boolean adminBootstrapEnabled;

    @Value("${app.admin.bootstrap-secret:}")
    private String adminBootstrapSecret;

    @Value("${app.dev-bootstrap.enabled:false}")
    private boolean devBootstrapEnabled;

    @Value("${app.legacy-first-owner-setup.enabled:false}")
    private boolean legacyFirstOwnerSetupEnabled;

    public OwnerOnboardingService(
            OwnerOnboardingRepository onboardingRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {
        this.onboardingRepository = onboardingRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public OnboardingStatusResponse getOnboardingStatus() {
        boolean hasOwner = userRepository.existsActiveOwner();
        return new OnboardingStatusResponse(hasOwner, legacyFirstOwnerSetupEnabled && !hasOwner);
    }

    /**
     * Legacy initial Owner setup — disabled by default (app.legacy-first-owner-setup.enabled=false)
     * and permanently closed once any active Owner exists.
     */
    @Transactional
    public User setupInitialOwner(FirstOwnerSetupRequest req) {
        if (!legacyFirstOwnerSetupEnabled) {
            throw new ResponseStatusException(
                    HttpStatus.GONE,
                    "Legacy first-owner setup is disabled. Provision an ADMIN and use the authenticated owner application workflow.");
        }
        bootstrapLock.lock();
        try {
            if (userRepository.existsActiveOwner()) {
                log.warn("AUDIT: Blocked first-owner-setup attempt for email={} because an active Owner already exists",
                        normalizeEmail(req.email()));
                throw new IllegalStateException(
                        "Initial owner setup is already complete. Additional owners must apply through the onboarding workflow.");
            }

            String normalizedEmail = normalizeEmail(req.email());
            Optional<User> existing = findExistingByNormalizedEmail(normalizedEmail);
            LocalDateTime now = LocalDateTime.now();

            if (existing.isPresent()) {
                User user = existing.get();
                if (!"ACTIVE".equals(user.getStatus())) {
                    throw new IllegalArgumentException("User account is not active");
                }
                user.getRoles().add(Role.OWNER);
                user.setRole(Role.OWNER);
                user.setEmailVerified(true);
                if (user.getPasswordHash() == null) {
                    user.setPasswordHash(passwordEncoder.encode(req.password()));
                }
                if (req.phone() != null && !req.phone().isBlank()) {
                    user.setPhone(req.phone().trim());
                }
                user.setUpdatedAt(now);
                User saved = userRepository.save(user);
                log.info("AUDIT: Promoted existing user id={} (email={}) to initial OWNER during first-owner setup",
                        saved.getId(), saved.getEmail());
                return saved;
            }

            User owner = new User();
            owner.setName(req.name().trim());
            owner.setEmail(normalizedEmail);
            owner.setPasswordHash(passwordEncoder.encode(req.password()));
            owner.setPhone(req.phone() != null && !req.phone().isBlank() ? req.phone().trim() : null);
            owner.setRole(Role.OWNER);
            owner.getRoles().add(Role.OWNER);
            owner.setStatus("ACTIVE");
            owner.setEmailVerified(true);
            owner.setAuthProvider("LOCAL");
            owner.setCreatedAt(now);
            owner.setUpdatedAt(now);

            User saved = userRepository.save(owner);
            log.info("AUDIT: Provisioned initial OWNER account id={} (email={}) via first-owner setup",
                    saved.getId(), saved.getEmail());
            return saved;
        } finally {
            bootstrapLock.unlock();
        }
    }

    /**
     * Securely creates or promotes the very first Owner account via Google Sign-In on a fresh installation.
     */
    @Transactional
    public User setupInitialOwnerWithGoogle(String idTokenString) {
        if (!legacyFirstOwnerSetupEnabled) {
            throw new ResponseStatusException(
                    HttpStatus.GONE,
                    "Legacy Google first-owner setup is disabled. Provision an ADMIN and use the authenticated owner application workflow.");
        }
        if (googleAuthService == null) {
            throw new IllegalStateException("Google OAuth is not configured on this server.");
        }
        GoogleUserInfo googleInfo = googleAuthService.verifyToken(idTokenString);
        if (!googleInfo.emailVerified() || googleInfo.email() == null || googleInfo.email().isBlank()) {
            throw new IllegalArgumentException("Google account must have a verified email address");
        }

        bootstrapLock.lock();
        try {
            if (userRepository.existsActiveOwner()) {
                log.warn("AUDIT: Blocked Google first-owner-setup attempt for email={} because an active Owner already exists",
                        normalizeEmail(googleInfo.email()));
                throw new IllegalStateException(
                        "Initial owner setup is already complete. Additional owners must apply through the onboarding workflow.");
            }

            String normalizedEmail = normalizeEmail(googleInfo.email());
            Optional<User> existing = userRepository.findByGoogleId(googleInfo.googleId());
            if (existing.isEmpty()) {
                existing = findExistingByNormalizedEmail(normalizedEmail);
            }

            LocalDateTime now = LocalDateTime.now();
            if (existing.isPresent()) {
                User user = existing.get();
                if (!"ACTIVE".equals(user.getStatus())) {
                    throw new IllegalArgumentException("User account is not active");
                }
                user.setGoogleId(googleInfo.googleId());
                if ("LOCAL".equalsIgnoreCase(user.getAuthProvider())) {
                    user.setAuthProvider("BOTH");
                }
                user.getRoles().add(Role.OWNER);
                user.setRole(Role.OWNER);
                user.setEmailVerified(true);
                user.setUpdatedAt(now);
                User saved = userRepository.save(user);
                log.info("AUDIT: Linked Google & promoted existing user id={} (email={}) to initial OWNER",
                        saved.getId(), saved.getEmail());
                return saved;
            }

            User owner = new User();
            owner.setName(googleInfo.name());
            owner.setEmail(normalizedEmail);
            owner.setGoogleId(googleInfo.googleId());
            owner.setPasswordHash(null);
            owner.setAuthProvider("GOOGLE");
            owner.setRole(Role.OWNER);
            owner.getRoles().add(Role.OWNER);
            owner.setStatus("ACTIVE");
            owner.setEmailVerified(true);
            owner.setCreatedAt(now);
            owner.setUpdatedAt(now);

            User saved = userRepository.save(owner);
            log.info("AUDIT: Provisioned initial OWNER account id={} (email={}) via Google first-owner setup",
                    saved.getId(), saved.getEmail());
            return saved;
        } finally {
            bootstrapLock.unlock();
        }
    }

    private Optional<User> findExistingByNormalizedEmail(String normalizedEmail) {
        List<User> matches = userRepository.findAllByNormalizedEmail(normalizedEmail);
        if (!matches.isEmpty()) {
            return matches.stream().filter(u -> "ACTIVE".equals(u.getStatus())).findFirst()
                    .or(() -> Optional.of(matches.get(0)));
        }
        return userRepository.findByEmailIgnoreCase(normalizedEmail);
    }

    /**
     * Controlled, one-time platform ADMIN provisioning endpoint.
     * Requires explicit configuration (app.admin.bootstrap-enabled=true), a strong bootstrap secret (>= 32 chars),
     * and permanently closes once any active ADMIN exists.
     */
    @Transactional
    public User bootstrapInitialAdmin(String providedSecret, String name, String email, String password) {
        if (!adminBootstrapEnabled || adminBootstrapSecret == null || adminBootstrapSecret.length() < 32) {
            throw new AccessDeniedException("Platform admin bootstrap is disabled");
        }
        if (providedSecret == null || !MessageDigest.isEqual(
                providedSecret.getBytes(StandardCharsets.UTF_8),
                adminBootstrapSecret.getBytes(StandardCharsets.UTF_8))) {
            log.warn("AUDIT: Rejected unauthorized admin bootstrap attempt for email={}", normalizeEmail(email));
            throw new AccessDeniedException("Invalid admin bootstrap secret");
        }
        if (email == null || email.isBlank() || password == null || password.length() < 8) {
            throw new IllegalArgumentException("Valid email and password (min 8 chars) are required");
        }

        bootstrapLock.lock();
        try {
            if (userRepository.existsActiveAdmin()) {
                log.warn("AUDIT: Blocked admin bootstrap attempt for email={} because an active ADMIN already exists",
                        normalizeEmail(email));
                throw new IllegalStateException("Platform administrator is already provisioned");
            }

            String normalizedEmail = normalizeEmail(email);
            if (userRepository.findByEmailIgnoreCase(normalizedEmail).isPresent()) {
                throw new IllegalArgumentException("Cannot bootstrap admin onto an existing account");
            }

            LocalDateTime now = LocalDateTime.now();
            User admin = new User();
            admin.setName(name != null && !name.isBlank() ? name.trim() : "Platform Admin");
            admin.setEmail(normalizedEmail);
            admin.setPasswordHash(passwordEncoder.encode(password));
            admin.setRole(Role.ADMIN);
            admin.getRoles().add(Role.ADMIN);
            admin.setStatus("ACTIVE");
            admin.setEmailVerified(true);
            admin.setAuthProvider("LOCAL");
            admin.setCreatedAt(now);
            admin.setUpdatedAt(now);

            User saved = userRepository.save(admin);
            log.info("AUDIT: Provisioned initial platform ADMIN account id={} (email={})", saved.getId(), saved.getEmail());
            return saved;
        } finally {
            bootstrapLock.unlock();
        }
    }

    /**
     * Authenticated user (e.g. TENANT) submits an application to become an independent OWNER.
     * Associates with SecurityUtil's authenticated userId and keeps the user as TENANT until ADMIN approval.
     */
    @Transactional
    public OwnerOnboardingResponse submitAuthenticatedApplication(Long userId, OwnerOnboardingSubmitRequest req) {
        User applicant = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Authenticated user not found"));

        if (!"ACTIVE".equalsIgnoreCase(applicant.getStatus())) {
            throw new IllegalArgumentException("User account is not active");
        }
        if (applicant.getRole() == Role.OWNER || applicant.getRoles().contains(Role.OWNER)) {
            throw new IllegalArgumentException("Your account already has Owner access.");
        }
        if (applicant.getRole() == Role.ADMIN || applicant.getRoles().contains(Role.ADMIN)) {
            throw new IllegalArgumentException("Administrator accounts cannot apply as Owners.");
        }

        String normalizedEmail = normalizeEmail(applicant.getEmail());
        if (onboardingRepository.existsByUserIdAndStatus(userId, "PENDING")
                || onboardingRepository.existsByEmailIgnoreCaseAndStatus(normalizedEmail, "PENDING")) {
            throw new IllegalArgumentException("You already have a pending owner application under review.");
        }

        OwnerOnboardingRequest onboarding = new OwnerOnboardingRequest();
        onboarding.setUser(applicant);
        onboarding.setName(req.name() != null && !req.name().isBlank() ? req.name().trim() : applicant.getName());
        onboarding.setEmail(normalizedEmail);
        onboarding.setPhone(req.phone() != null && !req.phone().isBlank() ? req.phone().trim() : applicant.getPhone());
        onboarding.setBusinessName(req.businessName() != null ? req.businessName().trim() : null);
        onboarding.setPropertyCount(req.propertyCount() != null ? req.propertyCount() : 1);
        onboarding.setNotes(req.notes() != null ? req.notes().trim() : null);
        onboarding.setStatus("PENDING");
        onboarding.setCreatedAt(LocalDateTime.now());

        OwnerOnboardingRequest saved = onboardingRepository.save(onboarding);
        log.info("AUDIT: User id={} (email={}) submitted owner application id={} (remains {})",
                userId, normalizedEmail, saved.getId(), applicant.getRole());
        return OwnerOnboardingResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<OwnerOnboardingResponse> getMyApplications(Long userId) {
        User applicant = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        return onboardingRepository.findByUserIdOrEmailOrderByCreatedAtDesc(userId, normalizeEmail(applicant.getEmail()))
                .stream()
                .map(OwnerOnboardingResponse::from)
                .toList();
    }

    @Transactional
    public OwnerOnboardingResponse submitOnboarding(OwnerOnboardingSubmitRequest req) {
        log.warn("AUDIT: Blocked deprecated unauthenticated owner onboarding attempt for email={}",
                normalizeEmail(req.email()));
        throw new ResponseStatusException(
                HttpStatus.GONE,
                "Public unauthenticated owner onboarding is disabled. Please register or sign in first and submit an owner application from your profile.");
    }

    @Transactional(readOnly = true)
    public List<OwnerOnboardingResponse> listRequests(String status) {
        List<OwnerOnboardingRequest> list;
        if (status != null && !status.isBlank()) {
            list = onboardingRepository.findByStatusOrderByCreatedAtDesc(status.toUpperCase(Locale.ROOT));
        } else {
            list = onboardingRepository.findAllByOrderByCreatedAtDesc();
        }
        return list.stream().map(OwnerOnboardingResponse::from).toList();
    }

    @Transactional
    public OwnerOnboardingResponse approveRequest(Long requestId, Long reviewerId) {
        User reviewer = userRepository.findById(reviewerId)
                .orElseThrow(() -> new IllegalArgumentException("Reviewer user not found"));

        if (reviewer.getRole() != Role.ADMIN && !reviewer.getRoles().contains(Role.ADMIN)) {
            throw new AccessDeniedException("Only platform administrators can review owner onboarding applications");
        }

        OwnerOnboardingRequest req = onboardingRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Onboarding request not found: " + requestId));

        if (!"PENDING".equalsIgnoreCase(req.getStatus())) {
            throw new IllegalStateException("Onboarding application has already been processed with status: " + req.getStatus());
        }

        req.setStatus("APPROVED");
        req.setReviewedBy(reviewer);
        req.setReviewedAt(LocalDateTime.now());
        OwnerOnboardingRequest savedReq = onboardingRepository.save(req);

        // Provision or upgrade the applicant's own account without merging into another owner
        String normalizedEmail = normalizeEmail(req.getEmail());
        Optional<User> optionalUser = req.getUser() != null
                ? userRepository.findById(req.getUser().getId())
                : userRepository.findByEmailIgnoreCase(normalizedEmail);

        User user;
        if (optionalUser.isPresent()) {
            user = optionalUser.get();
            if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
                throw new IllegalStateException("Applicant user account is not active");
            }
            user.getRoles().add(Role.OWNER);
            user.setRole(Role.OWNER);
            user.setEmailVerified(true);
            user.setUpdatedAt(LocalDateTime.now());
            userRepository.save(user);
            log.info("AUDIT: ADMIN id={} approved onboarding id={} and granted OWNER role to user id={} (email={})",
                    reviewerId, requestId, user.getId(), user.getEmail());
        } else {
            user = new User();
            user.setName(req.getName());
            user.setEmail(normalizedEmail);
            user.setPhone(req.getPhone());
            // Use applicant's chosen password hash if provided, otherwise generate secure fallback
            String passwordHash = (req.getPasswordHash() != null && !req.getPasswordHash().isBlank())
                    ? req.getPasswordHash()
                    : passwordEncoder.encode(TokenUtil.generateSecureToken());
            user.setPasswordHash(passwordHash);
            user.setRole(Role.OWNER);
            user.getRoles().add(Role.OWNER);
            user.setStatus("ACTIVE");
            user.setEmailVerified(true);
            user.setAuthProvider("LOCAL");
            LocalDateTime now = LocalDateTime.now();
            user.setCreatedAt(now);
            user.setUpdatedAt(now);
            User created = userRepository.save(user);
            log.info("AUDIT: Provisioned new OWNER account id={} (email={}) via onboarding approval id={}",
                    created.getId(), created.getEmail(), requestId);
        }

        return OwnerOnboardingResponse.from(savedReq);
    }

    @Transactional
    public OwnerOnboardingResponse rejectRequest(Long requestId, Long reviewerId, String reason) {
        User reviewer = userRepository.findById(reviewerId)
                .orElseThrow(() -> new IllegalArgumentException("Reviewer user not found"));

        if (reviewer.getRole() != Role.ADMIN && !reviewer.getRoles().contains(Role.ADMIN)) {
            throw new AccessDeniedException("Only platform administrators can review owner onboarding applications");
        }

        OwnerOnboardingRequest req = onboardingRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Onboarding request not found: " + requestId));

        if (!"PENDING".equalsIgnoreCase(req.getStatus())) {
            throw new IllegalStateException("Onboarding application has already been processed with status: " + req.getStatus());
        }

        req.setStatus("REJECTED");
        req.setReviewedBy(reviewer);
        req.setReviewedAt(LocalDateTime.now());
        String resolvedReason = (reason != null && !reason.isBlank())
                ? reason.trim()
                : "Application did not meet platform onboarding requirements.";
        req.setRejectionReason(resolvedReason);
        OwnerOnboardingRequest savedReq = onboardingRepository.save(req);
        log.info("AUDIT: ADMIN id={} rejected owner onboarding application id={} for email={} reason={}",
                reviewerId, requestId, req.getEmail(), resolvedReason);
        return OwnerOnboardingResponse.from(savedReq);
    }

    /**
     * Bootstrap an initial owner in explicitly enabled dev/test environments only.
     */
    @Transactional
    public User devBootstrapInitialOwner(String name, String email, String password) {
        if (!devBootstrapEnabled) {
            throw new AccessDeniedException("dev-bootstrap is disabled outside explicit development environments");
        }
        String normalizedEmail = normalizeEmail(email);

        Optional<User> existing = userRepository.findByEmailIgnoreCase(normalizedEmail);
        if (existing.isPresent()) {
            User u = existing.get();
            u.getRoles().add(Role.OWNER);
            u.setRole(Role.OWNER);
            u.setEmailVerified(true);
            u.setUpdatedAt(LocalDateTime.now());
            User saved = userRepository.save(u);
            log.info("AUDIT: Bootstrapped OWNER role for existing user id={} (email={})", saved.getId(), saved.getEmail());
            return saved;
        }

        User newUser = new User();
        newUser.setName(name.trim());
        newUser.setEmail(normalizedEmail);
        newUser.setPasswordHash(passwordEncoder.encode(password));
        newUser.setRole(Role.OWNER);
        newUser.getRoles().add(Role.OWNER);
        newUser.setStatus("ACTIVE");
        newUser.setEmailVerified(true);
        newUser.setAuthProvider("LOCAL");
        LocalDateTime now = LocalDateTime.now();
        newUser.setCreatedAt(now);
        newUser.setUpdatedAt(now);
        User saved = userRepository.save(newUser);
        log.info("AUDIT: Bootstrapped new initial OWNER user id={} (email={})", saved.getId(), saved.getEmail());
        return saved;
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
