package com.example.rental_management.billing.repository;

import com.example.rental_management.billing.entity.RazorpayWebhookEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface RazorpayWebhookEventRepository extends JpaRepository<RazorpayWebhookEvent, Long> {
    Optional<RazorpayWebhookEvent> findByEventId(String eventId);
}

