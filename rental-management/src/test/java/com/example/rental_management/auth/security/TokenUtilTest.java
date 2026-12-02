package com.example.rental_management.auth.security;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TokenUtilTest {

    @Test
    void generateSecureToken_returns64CharHexString() {
        String token1 = TokenUtil.generateSecureToken();
        String token2 = TokenUtil.generateSecureToken();

        assertThat(token1).isNotNull().hasSize(64);
        assertThat(token2).isNotNull().hasSize(64);
        assertThat(token1).isNotEqualTo(token2);
        assertThat(token1).matches("^[0-9a-f]{64}$");
    }

    @Test
    void hashToken_producesConsistentSha256Hex() {
        String raw = "sample-secret-token-123";
        String hash1 = TokenUtil.hashToken(raw);
        String hash2 = TokenUtil.hashToken(raw);

        assertThat(hash1).isNotNull().hasSize(64);
        assertThat(hash1).isEqualTo(hash2);
        assertThat(hash1).matches("^[0-9a-f]{64}$");
    }

    @Test
    void hashToken_throwsOnBlankOrNull() {
        assertThatThrownBy(() -> TokenUtil.hashToken(null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> TokenUtil.hashToken("   "))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
