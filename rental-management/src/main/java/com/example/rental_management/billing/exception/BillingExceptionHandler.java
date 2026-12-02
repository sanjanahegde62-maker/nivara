package com.example.rental_management.billing.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Translates billing domain exceptions into clean JSON error responses.
 * Stack traces are never included in the response body.
 */
@RestControllerAdvice
public class BillingExceptionHandler {

    @ExceptionHandler(BillingAccessDeniedException.class)
    public ResponseEntity<Map<String, Object>> handleAccessDenied(BillingAccessDeniedException ex) {
        return error(HttpStatus.FORBIDDEN, ex.getMessage());
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<Map<String, Object>> handleNotFound(ResourceNotFoundException ex) {
        return error(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(DuplicateChargeException.class)
    public ResponseEntity<Map<String, Object>> handleDuplicate(DuplicateChargeException ex) {
        return error(HttpStatus.CONFLICT, ex.getMessage());
    }

    @ExceptionHandler(InvalidPaymentException.class)
    public ResponseEntity<Map<String, Object>> handleInvalidPayment(InvalidPaymentException ex) {
        return error(HttpStatus.UNPROCESSABLE_ENTITY, ex.getMessage());
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, Object>> handleIllegalState(IllegalStateException ex) {
        String msg = ex.getMessage();
        if (msg == null) {
            return error(HttpStatus.UNPROCESSABLE_ENTITY, "The billing operation could not be completed.");
        }
        // Known billing domain message — pass through as 422
        if ("rent charges can only be created for an active lease".equals(msg)) {
            return error(HttpStatus.UNPROCESSABLE_ENTITY, msg);
        }
        // Known safe domain messages from application, lease, and maintenance services
        // — pass through as 409 Conflict so the frontend can display them.
        if (msg.contains("not available for application") ||
                msg.contains("already applied for this unit") ||
                msg.contains("already been reviewed") ||
                msg.contains("lease can be only created") ||
                msg.contains("lease already exists for this application") ||
                msg.contains("unit already has an active lease") ||
                msg.contains("only owner or manager can assign") ||
                msg.contains("can only assign a request that is currently OPEN") ||
                msg.contains("invalid status transition") ||
                msg.contains("only maintenance staff can update this status") ||
                msg.contains("only owner or manager can close") ||
                msg.contains("tenant does not have an active lease for this unit") ||
                msg.contains("Initial owner setup is already complete") ||
                msg.contains("Onboarding application") ||
                msg.contains("Google OAuth is not configured")) {
            return error(HttpStatus.CONFLICT, msg);
        }
        // Unknown state exception — hide internal detail
        return error(HttpStatus.UNPROCESSABLE_ENTITY, "The billing operation could not be completed.");
    }

    @ExceptionHandler(InvalidBillingRequestException.class)
    public ResponseEntity<Map<String, Object>> handleInvalidBillingRequest(InvalidBillingRequestException ex) {
        return error(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    private ResponseEntity<Map<String, Object>> error(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of(
                "timestamp", LocalDateTime.now().toString(),
                "status", status.value(),
                "error", status.getReasonPhrase(),
                "message", message
        ));
    }
}
