package com.example.rental_management.billing.exception;

import com.example.rental_management.common.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.junit.jupiter.api.Assertions.*;

class BillingExceptionHandlerTest {
    private final BillingExceptionHandler handler = new BillingExceptionHandler();

    @Test
    void billingRequestValidationIsMappedWithoutHandlingOtherDomains() {
        assertEquals("rentChargeId is required", handler.handleInvalidBillingRequest(
                new InvalidBillingRequestException("rentChargeId is required")).getBody().get("message"));
        assertEquals("paymentMethod is required", handler.handleInvalidBillingRequest(
                new InvalidBillingRequestException("paymentMethod is required")).getBody().get("message"));
    }

    @Test
    void registrationDuplicateMessageUsesTheCommonHandler() {
        var response = new GlobalExceptionHandler().handleIllegalArgument(
                new IllegalArgumentException("email already registered"));

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertEquals("email already registered", response.getBody().get("message"));
    }

    @Test
    void unexpectedStateMessageIsHiddenAndKnownBusinessMessageRemains() {
        // Unknown message — hidden
        assertEquals("The billing operation could not be completed.", handler.handleIllegalState(
                new IllegalStateException("database connection failed at /secret")).getBody().get("message"));
        // null message — hidden
        assertEquals("The billing operation could not be completed.", handler.handleIllegalState(
                new IllegalStateException((String) null)).getBody().get("message"));
        // Billing domain message — pass through as 422
        assertEquals("rent charges can only be created for an active lease", handler.handleIllegalState(
                new IllegalStateException("rent charges can only be created for an active lease")).getBody().get("message"));
        // Application domain messages — pass through as 409
        assertEquals("unit is not available for application", handler.handleIllegalState(
                new IllegalStateException("unit is not available for application")).getBody().get("message"));
        assertEquals("you have already applied for this unit", handler.handleIllegalState(
                new IllegalStateException("you have already applied for this unit")).getBody().get("message"));
        assertEquals("application has already been reviewed", handler.handleIllegalState(
                new IllegalStateException("application has already been reviewed")).getBody().get("message"));
        // Lease domain messages — pass through as 409
        assertEquals("lease can be only created for an approved application", handler.handleIllegalState(
                new IllegalStateException("lease can be only created for an approved application")).getBody().get("message"));
        assertEquals("lease already exists for this application", handler.handleIllegalState(
                new IllegalStateException("lease already exists for this application")).getBody().get("message"));
        // Maintenance domain messages — pass through as 409
        assertEquals("invalid status transition from OPEN to CLOSED", handler.handleIllegalState(
                new IllegalStateException("invalid status transition from OPEN to CLOSED")).getBody().get("message"));
        assertEquals("only maintenance staff can update this status", handler.handleIllegalState(
                new IllegalStateException("only maintenance staff can update this status")).getBody().get("message"));
    }

    @Test
    void explicitDomainMessagesRemainVisibleWithoutStackTrace() {
        var response = handler.handleInvalidPayment(new InvalidPaymentException("payment amount must be greater than zero"));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, response.getStatusCode());
        assertEquals("payment amount must be greater than zero", response.getBody().get("message"));
        assertFalse(response.getBody().containsKey("trace"));
    }
}
