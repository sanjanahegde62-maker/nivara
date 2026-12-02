package com.example.rental_management.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.HashMap;
import java.util.Map;

/**
 * Loads .env configuration into Spring's Environment at startup if present.
 * Ensures local runs and tests automatically pick up credentials and secrets
 * without requiring manual shell export commands.
 */
@Order(Ordered.LOWEST_PRECEDENCE)
public class DotenvEnvironmentPostProcessor implements EnvironmentPostProcessor {

    private static final String PROPERTY_SOURCE_NAME = "dotenvProperties";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        Path envPath = findEnvFile();
        if (envPath == null || !Files.isRegularFile(envPath)) {
            return;
        }

        Map<String, Object> envProperties = new HashMap<>();
        try (BufferedReader reader = Files.newBufferedReader(envPath, StandardCharsets.UTF_8)) {
            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty() || line.startsWith("#")) {
                    continue;
                }
                int eqIdx = line.indexOf('=');
                if (eqIdx <= 0) {
                    continue;
                }
                String key = line.substring(0, eqIdx).trim();
                String rawValue = line.substring(eqIdx + 1).trim();

                // Strip surrounding single or double quotes
                if ((rawValue.startsWith("\"") && rawValue.endsWith("\"") && rawValue.length() >= 2) ||
                    (rawValue.startsWith("'") && rawValue.endsWith("'") && rawValue.length() >= 2)) {
                    rawValue = rawValue.substring(1, rawValue.length() - 1);
                }

                // Put in properties if not already set in System environment
                if (System.getenv(key) == null) {
                    envProperties.put(key, rawValue);
                }
            }
        } catch (IOException ignored) {
            return;
        }

        if (!envProperties.isEmpty()) {
            // Also bridge common fallbacks for tests and spring datasource
            if (envProperties.containsKey("DB_PASSWORD")) {
                envProperties.put("spring.datasource.password", envProperties.get("DB_PASSWORD"));
                if (!envProperties.containsKey("TEST_DB_PASSWORD")) {
                    envProperties.put("TEST_DB_PASSWORD", envProperties.get("DB_PASSWORD"));
                }
            }
            if (envProperties.containsKey("DB_URL")) {
                envProperties.put("spring.datasource.url", envProperties.get("DB_URL"));
                if (!envProperties.containsKey("TEST_DB_URL")) {
                    envProperties.put("TEST_DB_URL", envProperties.get("DB_URL"));
                }
            }
            if (envProperties.containsKey("DB_USERNAME")) {
                envProperties.put("spring.datasource.username", envProperties.get("DB_USERNAME"));
                if (!envProperties.containsKey("TEST_DB_USERNAME")) {
                    envProperties.put("TEST_DB_USERNAME", envProperties.get("DB_USERNAME"));
                }
            }
            if (!envProperties.containsKey("JWT_SECRET") && System.getenv("JWT_SECRET") == null) {
                // Development fallback secret (256-bit hex)
                envProperties.put("JWT_SECRET", "b7c25227ad68fc260dddb7e6a57d0fce7c0c1b4e5d6a7f8e9a0b1c2d3e4f5a6b");
            }

            environment.getPropertySources().addFirst(new MapPropertySource(PROPERTY_SOURCE_NAME, envProperties));
        }
    }

    private Path findEnvFile() {
        // Check current working directory, up to 3 parent directories, and common subdirectories
        Path current = Paths.get("").toAbsolutePath();
        for (int i = 0; i < 4 && current != null; i++) {
            Path candidate = current.resolve(".env");
            if (Files.exists(candidate)) {
                return candidate;
            }
            Path nested = current.resolve("rental-management").resolve(".env");
            if (Files.exists(nested)) {
                return nested;
            }
            current = current.getParent();
        }
        return null;
    }
}
