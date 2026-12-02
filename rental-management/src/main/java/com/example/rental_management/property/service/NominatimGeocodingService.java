package com.example.rental_management.property.service;

import com.example.rental_management.property.dto.Coordinates;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class NominatimGeocodingService implements GeocodingService {

    private static final Logger log = LoggerFactory.getLogger(NominatimGeocodingService.class);
    private static final Pattern LAT_PATTERN = Pattern.compile("\"lat\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern LON_PATTERN = Pattern.compile("\"lon\"\\s*:\\s*\"([^\"]+)\"");

    private final boolean enabled;
    private final String userAgent;
    private final HttpClient httpClient;
    private final Map<String, Optional<Coordinates>> cache = new ConcurrentHashMap<>();

    public NominatimGeocodingService(
            @Value("${app.geocoding.enabled:true}") boolean enabled,
            @Value("${app.geocoding.user-agent:NivaraRentalManagement/1.0 (contact@nivara.internal)}") String userAgent
    ) {
        this.enabled = enabled;
        this.userAgent = userAgent;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(4))
                .build();
    }

    @Override
    public Optional<Coordinates> geocodeAddress(String address) {
        if (!enabled || address == null || address.trim().isEmpty()) {
            return Optional.empty();
        }

        String normalizedKey = address.trim().toLowerCase();
        return cache.computeIfAbsent(normalizedKey, this::executeGeocodeRequest);
    }

    private Optional<Coordinates> executeGeocodeRequest(String addressKey) {
        try {
            String encoded = URLEncoder.encode(addressKey, StandardCharsets.UTF_8);
            String url = "https://nominatim.openstreetmap.org/search?q=" + encoded + "&format=json&limit=1";

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("User-Agent", userAgent)
                    .header("Accept", "application/json")
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() == 200 && response.body() != null && !response.body().isBlank()) {
                String body = response.body();
                Matcher latMatcher = LAT_PATTERN.matcher(body);
                Matcher lonMatcher = LON_PATTERN.matcher(body);

                if (latMatcher.find() && lonMatcher.find()) {
                    double lat = Double.parseDouble(latMatcher.group(1));
                    double lon = Double.parseDouble(lonMatcher.group(1));

                    if (Coordinates.isValid(lat, lon)) {
                        log.info("Geocoded address '{}' to coordinates ({}, {})", addressKey, lat, lon);
                        return Optional.of(new Coordinates(lat, lon));
                    }
                }
            } else {
                log.warn("Nominatim geocoding HTTP {} response for address '{}'", response.statusCode(), addressKey);
            }
        } catch (Exception e) {
            log.warn("Failed to geocode address '{}': {}", addressKey, e.getMessage());
        }

        return Optional.empty();
    }
}
