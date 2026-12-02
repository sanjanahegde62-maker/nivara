package com.example.rental_management.auth.service;

import com.example.rental_management.auth.dto.AuthMessageResponse;
import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.example.rental_management.auth.entity.EmailVerificationToken;
import com.example.rental_management.auth.entity.PasswordResetToken;
import com.example.rental_management.auth.repository.EmailVerificationTokenRepository;
import com.example.rental_management.auth.repository.PasswordResetTokenRepository;
import com.example.rental_management.auth.security.TokenUtil;
import com.example.rental_management.property.repository.PropertyRepository;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import jakarta.validation.constraints.NotNull;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final EmailService emailService;
    private final GoogleAuthService googleAuthService;
    private final EmailVerificationTokenRepository emailVerificationTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired(required = false)
    private PropertyRepository propertyRepository;

    @Autowired
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            EmailService emailService,
            GoogleAuthService googleAuthService,
            EmailVerificationTokenRepository emailVerificationTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.emailService = emailService;
        this.googleAuthService = googleAuthService;
        this.emailVerificationTokenRepository = emailVerificationTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
    }

    @Transactional
    public User register(String name, String email, String password, String phone, @NotNull Role role) {
        if (role != null && role != Role.TENANT && role != Role.OWNER) {
            throw new IllegalArgumentException(
                    "Public registration is only permitted for tenants and property owners. Staff must onboard through owner invitations.");
        }
        Role effectiveRole = (role == Role.OWNER) ? Role.OWNER : Role.TENANT;
        String normalizedEmail = normalizeEmail(email);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)
                || !userRepository.findAllByNormalizedEmail(normalizedEmail).isEmpty()) {
            throw new IllegalArgumentException("An account with this email address is already registered");
        }
        User user = new User();
        user.setName(name.trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setPhone(phone == null || phone.isBlank() ? null : phone.trim());
        user.setRole(effectiveRole);
        user.getRoles().add(effectiveRole);
        user.setAuthProvider("LOCAL");
        user.setEmailVerified(false);
        user.setStatus("ACTIVE");

        LocalDateTime now = LocalDateTime.now();
        user.setCreatedAt(now);
        user.setUpdatedAt(now);
        User savedUser = userRepository.save(user);

        log.info("AUDIT: Registered new user {} (id={}) with role {}", savedUser.getEmail(), savedUser.getId(), effectiveRole);

        // Generate and dispatch verification email
        try {
            issueAndSendVerificationToken(savedUser);
        } catch (Exception ex) {
            log.warn("Failed to dispatch initial verification email for {}: {}", savedUser.getEmail(), ex.getMessage());
        }

        return savedUser;
    }

    public User login(String email, String password) {
        String normalizedEmail = normalizeEmail(email);
        List<User> matches = userRepository.findAllByNormalizedEmail(normalizedEmail);
        User user = matches.stream()
                .filter(u -> "ACTIVE".equals(u.getStatus()))
                .min(accountPriorityComparator())
                .or(() -> userRepository.findByEmailIgnoreCase(normalizedEmail))
                .orElseThrow(() -> new IllegalArgumentException("invalid email or password"));

        if (user.getPasswordHash() == null) {
            // User registered via Google OAuth and has never created a password
            throw new IllegalArgumentException("This account is configured to sign in with Google. Please use 'Continue with Google'.");
        }

        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new IllegalArgumentException("invalid email or password");
        }
        if (!"ACTIVE".equals(user.getStatus())) {
            throw new IllegalArgumentException("user account is not active");
        }
        log.info("AUDIT: User {} (id={}) logged in successfully with active role {}",
                user.getEmail(), user.getId(), user.getRole());
        return user;
    }

    /**
     * Authenticates or registers a user via Google OAuth 2.0 / OpenID Connect ID token.
     */
    @Transactional
    public User googleLoginOrRegister(String idTokenString, Role requestedRole) {
        GoogleUserInfo googleInfo = googleAuthService.verifyToken(idTokenString);
        if (!googleInfo.emailVerified() || googleInfo.email() == null || googleInfo.email().isBlank()) {
            throw new IllegalArgumentException("Google account must have a verified email address");
        }

        String normalizedEmail = normalizeEmail(googleInfo.email());

        // Collect all existing accounts matching the verified email (handles case/whitespace variants safely)
        List<User> emailMatches = new ArrayList<>(userRepository.findAllByNormalizedEmail(normalizedEmail));
        if (emailMatches.isEmpty()) {
            userRepository.findByEmailIgnoreCase(normalizedEmail).ifPresent(emailMatches::add);
        }

        // 1. Try finding user already linked to this Google subject ID
        Optional<User> byGoogleId = userRepository.findByGoogleId(googleInfo.googleId());
        if (byGoogleId.isPresent()) {
            User linkedUser = byGoogleId.get();

            // Check if a duplicate Google-only shell account was previously created for the same verified email
            // while an original local/property-owning account exists.
            Optional<User> primaryOriginal = findReconciliationTarget(linkedUser, emailMatches, normalizedEmail);
            if (primaryOriginal.isPresent()) {
                User original = primaryOriginal.get();
                // Detach googleId from the empty duplicate shell and mark it merged so referential integrity is preserved
                linkedUser.setGoogleId(null);
                linkedUser.setStatus("MERGED");
                linkedUser.setUpdatedAt(LocalDateTime.now());
                userRepository.saveAndFlush(linkedUser);

                log.info("AUDIT: Reconciled duplicate Google shell user id={} into original user id={} (email={})",
                        linkedUser.getId(), original.getId(), original.getEmail());
                return linkGoogleIdentityToUser(original, googleInfo.googleId());
            }

            if (!"ACTIVE".equals(linkedUser.getStatus())) {
                throw new IllegalArgumentException("user account is not active");
            }
            boolean changed = false;
            if (!linkedUser.isEmailVerified()) {
                linkedUser.setEmailVerified(true);
                changed = true;
            }
            if (linkedUser.getRole() != null && !linkedUser.getRoles().contains(linkedUser.getRole())) {
                linkedUser.getRoles().add(linkedUser.getRole());
                changed = true;
            }
            if (requestedRole == Role.OWNER
                    && linkedUser.getRole() != Role.ADMIN
                    && !linkedUser.getRoles().contains(Role.ADMIN)
                    && !linkedUser.getRoles().contains(Role.OWNER)) {
                linkedUser.getRoles().add(Role.OWNER);
                linkedUser.setRole(Role.OWNER);
                changed = true;
                log.info("AUDIT: Enabled OWNER role via Google Sign-In for existing user id={} (email={})",
                        linkedUser.getId(), linkedUser.getEmail());
            }
            if (changed) {
                linkedUser.setUpdatedAt(LocalDateTime.now());
                return userRepository.save(linkedUser);
            }
            return linkedUser;
        }

        // 2. Try finding existing user by verified email (Safe Account Linking)
        if (!emailMatches.isEmpty()) {
            User primaryUser = selectPrimaryAccount(emailMatches);
            User linked = linkGoogleIdentityToUser(primaryUser, googleInfo.googleId());
            if (requestedRole == Role.OWNER
                    && linked.getRole() != Role.ADMIN
                    && !linked.getRoles().contains(Role.ADMIN)
                    && !linked.getRoles().contains(Role.OWNER)) {
                linked.getRoles().add(Role.OWNER);
                linked.setRole(Role.OWNER);
                linked.setUpdatedAt(LocalDateTime.now());
                linked = userRepository.save(linked);
                log.info("AUDIT: Enabled OWNER role via Google Sign-In for linked user id={} (email={})",
                        linked.getId(), linked.getEmail());
            }
            return linked;
        }

        // 3. Register new user via Google - allow TENANT or OWNER; never ADMIN or staff
        Role assignedRole = (requestedRole == Role.OWNER) ? Role.OWNER : Role.TENANT;
        User newUser = new User();
        newUser.setName(googleInfo.name());
        newUser.setEmail(normalizedEmail);
        newUser.setGoogleId(googleInfo.googleId());
        newUser.setPasswordHash(null); // No dummy password
        newUser.setAuthProvider("GOOGLE");
        newUser.setRole(assignedRole);
        newUser.getRoles().add(assignedRole);
        newUser.setEmailVerified(true); // Google verified email
        newUser.setStatus("ACTIVE");

        LocalDateTime now = LocalDateTime.now();
        newUser.setCreatedAt(now);
        newUser.setUpdatedAt(now);

        User savedUser = userRepository.save(newUser);
        log.info("AUDIT: Created new user via Google Sign-In: {} (id={}) with role: {}",
                savedUser.getEmail(), savedUser.getId(), assignedRole);
        return savedUser;
    }

    private User linkGoogleIdentityToUser(User user, String googleId) {
        if (!"ACTIVE".equals(user.getStatus())) {
            throw new IllegalArgumentException("user account is not active");
        }
        // Prevent unverified local pre-registered accounts from retaining unauthorized password access
        if (!user.isEmailVerified() && user.getPasswordHash() != null) {
            user.setPasswordHash(null);
            user.setAuthProvider("GOOGLE");
            log.warn("AUDIT: Cleared unverified local passwordHash on user id={} (email={}) during verified Google link",
                    user.getId(), user.getEmail());
        } else if (user.getAuthProvider() == null || "LOCAL".equalsIgnoreCase(user.getAuthProvider())) {
            user.setAuthProvider("BOTH");
        }
        user.setGoogleId(googleId);
        user.setEmailVerified(true);
        if (user.getRole() != null) {
            user.getRoles().add(user.getRole());
        }
        user.setUpdatedAt(LocalDateTime.now());
        User saved = userRepository.save(user);
        log.info("AUDIT: Linked Google account to existing user id={} (email={}, role={})",
                saved.getId(), saved.getEmail(), saved.getRole());
        return saved;
    }

    private Optional<User> findReconciliationTarget(User linkedUser, List<User> emailMatches, String normalizedEmail) {
        if (emailMatches.size() <= 1) {
            return Optional.empty();
        }
        // Only reconcile if the currently linked user is a Google-only shell without a password or owned properties
        // and shares the exact same normalized verified email.
        boolean sameEmail = normalizeEmail(linkedUser.getEmail()).equals(normalizedEmail);
        boolean isGoogleOnlyShell = "GOOGLE".equalsIgnoreCase(linkedUser.getAuthProvider())
                && linkedUser.getPasswordHash() == null
                && !hasOwnedProperties(linkedUser.getId());
        if (!sameEmail || !isGoogleOnlyShell) {
            return Optional.empty();
        }

        return emailMatches.stream()
                .filter(candidate -> !candidate.getId().equals(linkedUser.getId()))
                .filter(candidate -> "ACTIVE".equals(candidate.getStatus()))
                .filter(candidate -> normalizeEmail(candidate.getEmail()).equals(normalizedEmail))
                .min(accountPriorityComparator());
    }

    private User selectPrimaryAccount(List<User> candidates) {
        return candidates.stream()
                .filter(u -> "ACTIVE".equals(u.getStatus()))
                .min(accountPriorityComparator())
                .orElseThrow(() -> new IllegalArgumentException("user account is not active"));
    }

    private Comparator<User> accountPriorityComparator() {
        return Comparator
                .comparing((User u) -> !hasOwnedProperties(u.getId()))
                .thenComparing(u -> u.getRole() != Role.OWNER)
                .thenComparing(u -> u.getPasswordHash() == null)
                .thenComparing(User::getId);
    }

    private boolean hasOwnedProperties(Long userId) {
        if (propertyRepository == null || userId == null) {
            return false;
        }
        return !propertyRepository.findByOwnerId(userId).isEmpty();
    }

    /**
     * Verifies an email using a raw token sent to the user's inbox.
     */
    @Transactional
    public AuthMessageResponse verifyEmail(String rawToken) {
        String tokenHash = TokenUtil.hashToken(rawToken);
        EmailVerificationToken verificationToken = emailVerificationTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or unrecognized email verification link."));

        if (verificationToken.isUsed()) {
            return new AuthMessageResponse("This verification link has already been used. Your email is verified.", true);
        }

        if (verificationToken.isExpired()) {
            throw new IllegalArgumentException("This verification link has expired. Please request a new verification email.");
        }

        verificationToken.setUsedAt(LocalDateTime.now());
        emailVerificationTokenRepository.save(verificationToken);

        User user = verificationToken.getUser();
        user.setEmailVerified(true);
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);

        return new AuthMessageResponse("Your email address has been successfully verified.", true);
    }

    /**
     * Resends a verification email, with a 60-second cooldown rate limit.
     */
    @Transactional
    public AuthMessageResponse resendVerificationEmail(String email) {
        String normalizedEmail = normalizeEmail(email);
        Optional<User> optionalUser = userRepository.findByEmailIgnoreCase(normalizedEmail);

        // Always return success message to avoid account enumeration
        if (optionalUser.isEmpty()) {
            return new AuthMessageResponse("If an unverified account exists for this email address, a verification link has been sent.", true);
        }

        User user = optionalUser.get();
        if (user.isEmailVerified()) {
            return new AuthMessageResponse("This email address is already verified.", true);
        }

        // Cooldown check
        Optional<EmailVerificationToken> latestToken = emailVerificationTokenRepository.findTopByUserIdOrderByCreatedAtDesc(user.getId());
        if (latestToken.isPresent()) {
            LocalDateTime cooldownUntil = latestToken.get().getCreatedAt().plusSeconds(60);
            if (LocalDateTime.now().isBefore(cooldownUntil)) {
                throw new IllegalArgumentException("Please wait at least 60 seconds before requesting another verification email.");
            }
        }

        // Invalidate old tokens & issue new
        emailVerificationTokenRepository.deleteByUserId(user.getId());
        issueAndSendVerificationToken(user);

        return new AuthMessageResponse("A new verification link has been sent to your email address.", true);
    }

    /**
     * Requests a password reset. Never reveals whether an account exists.
     */
    @Transactional
    public AuthMessageResponse requestPasswordReset(String email) {
        String normalizedEmail = normalizeEmail(email);
        List<User> matches = new ArrayList<>(userRepository.findAllByNormalizedEmail(normalizedEmail));
        if (matches.isEmpty()) {
            userRepository.findByEmailIgnoreCase(normalizedEmail).ifPresent(matches::add);
        }

        // Generic response prevents account enumeration
        String genericMessage = "If an account exists with this email address, password reset instructions have been sent.";

        Optional<User> activeUser = matches.stream()
                .filter(u -> "ACTIVE".equals(u.getStatus()))
                .min(accountPriorityComparator());

        if (activeUser.isEmpty()) {
            return new AuthMessageResponse(genericMessage, true);
        }

        User user = activeUser.get();

        // If user is Google-only and has no password
        if (user.getPasswordHash() == null) {
            emailService.sendGoogleAccountNoticeEmail(user.getEmail(), user.getName());
            return new AuthMessageResponse(genericMessage, true);
        }

        // Cooldown check (60 seconds)
        Optional<PasswordResetToken> latestToken = passwordResetTokenRepository.findTopByUserIdOrderByCreatedAtDesc(user.getId());
        if (latestToken.isPresent()) {
            LocalDateTime cooldownUntil = latestToken.get().getCreatedAt().plusSeconds(60);
            if (LocalDateTime.now().isBefore(cooldownUntil)) {
                return new AuthMessageResponse(genericMessage, true);
            }
        }

        // Invalidate old tokens and issue new 30-minute token
        passwordResetTokenRepository.deleteByUserId(user.getId());
        passwordResetTokenRepository.flush();

        String rawToken = TokenUtil.generateSecureToken();
        String tokenHash = TokenUtil.hashToken(rawToken);

        PasswordResetToken token = new PasswordResetToken();
        token.setUser(user);
        token.setTokenHash(tokenHash);
        token.setExpiresAt(LocalDateTime.now().plusMinutes(30));
        token.setCreatedAt(LocalDateTime.now());
        passwordResetTokenRepository.save(token);

        emailService.sendPasswordResetEmail(user.getEmail(), user.getName(), rawToken);
        return new AuthMessageResponse(genericMessage, true);
    }

    public Optional<String> getDevEmailPreviewUrl(String email) {
        return emailService.getDevPreviewUrl(email);
    }

    /**
     * Completes password reset with new password and single-use token consumption.
     */
    @Transactional
    public AuthMessageResponse resetPassword(String rawToken, String newPassword) {
        String tokenHash = TokenUtil.hashToken(rawToken);
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or unrecognized password reset link."));

        if (resetToken.isUsed()) {
            throw new IllegalArgumentException("This password reset link has already been used. Please request a new one.");
        }

        if (resetToken.isExpired()) {
            throw new IllegalArgumentException("This password reset link has expired. Please request a new one.");
        }

        resetToken.setUsedAt(LocalDateTime.now());
        passwordResetTokenRepository.save(resetToken);

        User user = resetToken.getUser();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        if ("GOOGLE".equalsIgnoreCase(user.getAuthProvider())) {
            user.setAuthProvider("BOTH");
        }
        user.setEmailVerified(true);
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);

        // Invalidate remaining tokens
        passwordResetTokenRepository.deleteByUserId(user.getId());

        // Send confirmation
        emailService.sendPasswordChangedEmail(user.getEmail(), user.getName());

        return new AuthMessageResponse("Your password has been successfully updated. You can now sign in with your new password.", true);
    }

    private void issueAndSendVerificationToken(User user) {
        String rawToken = TokenUtil.generateSecureToken();
        String tokenHash = TokenUtil.hashToken(rawToken);

        EmailVerificationToken token = new EmailVerificationToken();
        token.setUser(user);
        token.setTokenHash(tokenHash);
        token.setExpiresAt(LocalDateTime.now().plusHours(24));
        token.setCreatedAt(LocalDateTime.now());
        emailVerificationTokenRepository.save(token);

        emailService.sendVerificationEmail(user.getEmail(), user.getName(), rawToken);
    }

    public String generateToken(User user) {
        return jwtService.generateToken(user);
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    /** Changes the active workspace only when the persisted account has that role. */
    public User switchRole(Long userId, Role requestedRole, String email, String currentPassword) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("user not found"));
        if (!"ACTIVE".equals(user.getStatus())) {
            throw new AccessDeniedException("User account is not active");
        }
        if (email != null && !email.isBlank() && !user.getEmail().equalsIgnoreCase(email.trim())) {
            throw new IllegalArgumentException("Email does not match authenticated user");
        }
        if (currentPassword != null && !currentPassword.isBlank() && user.getPasswordHash() != null) {
            if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
                throw new IllegalArgumentException("Password could not be verified");
            }
        }
        if (!user.getRoles().contains(requestedRole)) {
            log.warn("AUDIT: Unauthorized role switch attempt by user {} (id={}) to unassigned role {}",
                    user.getEmail(), user.getId(), requestedRole);
            throw new AccessDeniedException("Requested role is not assigned to this account");
        }
        user.setRole(requestedRole);
        user.setUpdatedAt(LocalDateTime.now());
        User updated = userRepository.save(user);
        log.info("AUDIT: User {} (id={}) switched active workspace role to {}",
                updated.getEmail(), updated.getId(), requestedRole);
        return updated;
    }

    /**
     * Changes the password for the currently authenticated user only.
     */
    public void changePassword(Long userId, String currentPassword, String newPassword) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("user not found"));

        if (user.getPasswordHash() == null) {
            throw new IllegalStateException("Google-only accounts must use the verified email password setup/reset flow before setting a local password.");
        }
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new IllegalArgumentException("Current password is incorrect");
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        if ("GOOGLE".equalsIgnoreCase(user.getAuthProvider())) {
            user.setAuthProvider("BOTH");
        }
        user.setUpdatedAt(LocalDateTime.now());

        userRepository.save(user);
        log.info("AUDIT: User {} (id={}) changed password", user.getEmail(), user.getId());
        emailService.sendPasswordChangedEmail(user.getEmail(), user.getName());
    }
}
