package com.example.rental_management.billing.exception;

/** A safe client error for malformed billing operations. */
public class InvalidBillingRequestException extends RuntimeException {
    public InvalidBillingRequestException(String message) {
        super(message);
    }
}
