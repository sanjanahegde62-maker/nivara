package com.example.rental_management.auth;

import com.example.rental_management.auth.dto.AuthMessageResponse;
import com.example.rental_management.auth.dto.GoogleUserInfo;
import com.example.rental_management.auth.entity.EmailVerificationToken;
import com.example.rental_management.auth.entity.PasswordResetToken;
import com.example.rental_management.auth.repository.EmailVerificationTokenRepository;
import com.example.rental_management.auth.repository.PasswordResetTokenRepository;
import com.example.rental_management.auth.security.TokenUtil;
import com.example.rental_management.auth.service.AuthService;
import com.example.rental_management.auth.service.EmailService;
import com.example.rental_management.auth.service.GoogleAuthService;
import com.example.rental_management.auth.service.JwtService;
import com.example.rental_management.user.entity.Role;
import com.example.rental_management.user.entity.User;
import com.example.rental_management.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceEmailAndResetTest {

    @Mock UserRepository userRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock JwtService jwtService;
    @Mock EmailService emailService;
    @Mock GoogleAuthService googleAuthService;
    @Mock EmailVerificationTokenRepository emailVerificationTokenRepository;
    @Mock PasswordResetTokenRepository passwordResetTokenRepository;

    @InjectMocks AuthService authService;

    private User sampleUser;

    @BeforeEach
    void setUp() {
        sampleUser = new User();
        sampleUser.setId(10L);
        sampleUser.setName("Jane Doe");
        sampleUser.setEmail("jane@example.com");
        sampleUser.setPasswordHash("encodedPass");
        sampleUser.setRole(Role.TENANT);
        sampleUser.setStatus("ACTIVE");
        sampleUser.setAuthProvider("LOCAL");
        sampleUser.setEmailVerified(false);
        sampleUser.setCreatedAt(LocalDateTime.now());
        sampleUser.setUpdatedAt(LocalDateTime.now());
    }

    @Test
    void register_savesUserAndIssuesVerificationToken() {
        when(userRepository.existsByEmailIgnoreCase("new@example.com")).thenReturn(false);
        when(passwordEncoder.encode("Secret123!")).thenReturn("encodedHash");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setId(20L);
            return u;
        });

        User registered = authService.register("New Person", "new@example.com", "Secret123!", "1234567890", Role.TENANT);

        assertThat(registered.isEmailVerified()).isFalse();
        assertThat(registered.getAuthProvider()).isEqualTo("LOCAL");
        verify(emailVerificationTokenRepository).save(any(EmailVerificationToken.class));
        verify(emailService).sendVerificationEmail(eq("new@example.com"), eq("New Person"), anyString());
    }

    @Test
    void verifyEmail_success_marksUserVerifiedAndTokenUsed() {
        String rawToken = "my-secret-raw-token";
        String tokenHash = TokenUtil.hashToken(rawToken);

        EmailVerificationToken token = new EmailVerificationToken();
        token.setId(1L);
        token.setUser(sampleUser);
        token.setTokenHash(tokenHash);
        token.setExpiresAt(LocalDateTime.now().plusHours(12));
        token.setCreatedAt(LocalDateTime.now().minusHours(1));

        when(emailVerificationTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(token));

        AuthMessageResponse response = authService.verifyEmail(rawToken);

        assertThat(response.success()).isTrue();
        assertThat(token.isUsed()).isTrue();
        assertThat(sampleUser.isEmailVerified()).isTrue();
        verify(userRepository).save(sampleUser);
        verify(emailVerificationTokenRepository).save(token);
    }

    @Test
    void verifyEmail_expired_throwsException() {
        String rawToken = "expired-token";
        String tokenHash = TokenUtil.hashToken(rawToken);

        EmailVerificationToken token = new EmailVerificationToken();
        token.setId(2L);
        token.setUser(sampleUser);
        token.setTokenHash(tokenHash);
        token.setExpiresAt(LocalDateTime.now().minusMinutes(5));

        when(emailVerificationTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(token));

        assertThatThrownBy(() -> authService.verifyEmail(rawToken))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("expired");
    }

    @Test
    void resendVerificationEmail_enforcesRateLimitCooldown() {
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(sampleUser));

        EmailVerificationToken recentToken = new EmailVerificationToken();
        recentToken.setCreatedAt(LocalDateTime.now().minusSeconds(20)); // within 60s cooldown
        when(emailVerificationTokenRepository.findTopByUserIdOrderByCreatedAtDesc(10L))
                .thenReturn(Optional.of(recentToken));

        assertThatThrownBy(() -> authService.resendVerificationEmail("jane@example.com"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("at least 60 seconds");
    }

    @Test
    void requestPasswordReset_forLocalUser_generatesTokenAndSendsEmail() {
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(sampleUser));
        when(passwordResetTokenRepository.findTopByUserIdOrderByCreatedAtDesc(10L)).thenReturn(Optional.empty());

        AuthMessageResponse response = authService.requestPasswordReset("jane@example.com");

        assertThat(response.success()).isTrue();
        verify(passwordResetTokenRepository).deleteByUserId(10L);
        verify(passwordResetTokenRepository).save(any(PasswordResetToken.class));
        verify(emailService).sendPasswordResetEmail(eq("jane@example.com"), eq("Jane Doe"), anyString());
    }

    @Test
    void requestPasswordReset_forGoogleOnlyUser_issuesResetTokenSoUserCanSetPassword() {
        sampleUser.setPasswordHash(null);
        sampleUser.setAuthProvider("GOOGLE");
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(sampleUser));
        when(passwordResetTokenRepository.findTopByUserIdOrderByCreatedAtDesc(10L)).thenReturn(Optional.empty());

        AuthMessageResponse response = authService.requestPasswordReset("jane@example.com");

        assertThat(response.success()).isTrue();
        verify(passwordResetTokenRepository).deleteByUserId(10L);
        verify(passwordResetTokenRepository).save(any(PasswordResetToken.class));
        verify(emailService).sendPasswordResetEmail(eq("jane@example.com"), eq("Jane Doe"), anyString());
    }

    @Test
    void resetPassword_success_updatesPasswordAndInvalidatesTokens() {
        String rawToken = "valid-reset-token";
        String tokenHash = TokenUtil.hashToken(rawToken);

        PasswordResetToken token = new PasswordResetToken();
        token.setId(3L);
        token.setUser(sampleUser);
        token.setTokenHash(tokenHash);
        token.setExpiresAt(LocalDateTime.now().plusMinutes(15));
        token.setCreatedAt(LocalDateTime.now().minusMinutes(5));

        when(passwordResetTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(token));
        when(passwordEncoder.encode("BrandNewPassword1!")).thenReturn("newHashedPassword");

        AuthMessageResponse response = authService.resetPassword(rawToken, "BrandNewPassword1!");

        assertThat(response.success()).isTrue();
        assertThat(token.isUsed()).isTrue();
        assertThat(sampleUser.getPasswordHash()).isEqualTo("newHashedPassword");
        verify(userRepository).save(sampleUser);
        verify(emailService).sendPasswordChangedEmail("jane@example.com", "Jane Doe");
        verify(passwordResetTokenRepository).deleteByUserId(sampleUser.getId());
    }

    @Test
    void googleLoginOrRegister_newUser_createsAccountWithVerifiedEmail() {
        GoogleUserInfo googleInfo = new GoogleUserInfo("g-12345", "alex@example.com", "Alex Smith", true);
        when(googleAuthService.verifyToken("valid-id-token")).thenReturn(googleInfo);
        when(userRepository.findByGoogleId("g-12345")).thenReturn(Optional.empty());
        when(userRepository.findByEmailIgnoreCase("alex@example.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User user = authService.googleLoginOrRegister("valid-id-token", Role.OWNER);

        assertThat(user.getEmail()).isEqualTo("alex@example.com");
        assertThat(user.getGoogleId()).isEqualTo("g-12345");
        assertThat(user.getName()).isEqualTo("Alex Smith");
        assertThat(user.getRole()).isEqualTo(Role.OWNER);
        assertThat(user.getPasswordHash()).isNull();
        assertThat(user.getAuthProvider()).isEqualTo("GOOGLE");
        assertThat(user.isEmailVerified()).isTrue();
    }

    @Test
    void googleLoginOrRegister_existingEmail_linksGoogleIdSafely() {
        sampleUser.setEmailVerified(true);
        GoogleUserInfo googleInfo = new GoogleUserInfo("g-99999", "jane@example.com", "Jane Doe", true);
        when(googleAuthService.verifyToken("valid-id-token")).thenReturn(googleInfo);
        when(userRepository.findByGoogleId("g-99999")).thenReturn(Optional.empty());
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(sampleUser));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User user = authService.googleLoginOrRegister("valid-id-token", null);

        assertThat(user.getGoogleId()).isEqualTo("g-99999");
        assertThat(user.getAuthProvider()).isEqualTo("BOTH");
        assertThat(user.isEmailVerified()).isTrue();
        assertThat(user.getRole()).isEqualTo(Role.TENANT); // Preserved existing role!
    }

    @Test
    void googleLoginOrRegister_unverifiedLocalAccount_clearsPasswordHash() {
        sampleUser.setEmailVerified(false);
        GoogleUserInfo googleInfo = new GoogleUserInfo("g-99999", "jane@example.com", "Jane Doe", true);
        when(googleAuthService.verifyToken("valid-id-token")).thenReturn(googleInfo);
        when(userRepository.findByGoogleId("g-99999")).thenReturn(Optional.empty());
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(sampleUser));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User user = authService.googleLoginOrRegister("valid-id-token", null);

        assertThat(user.getGoogleId()).isEqualTo("g-99999");
        assertThat(user.getPasswordHash()).isNull();
        assertThat(user.getAuthProvider()).isEqualTo("GOOGLE");
        assertThat(user.isEmailVerified()).isTrue();
    }
}
