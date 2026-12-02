package com.example.rental_management.report.dto;

public record LeaseOverviewSummary(
        int activeLeases,
        int expiringSoonLeases,
        int expiredLeases,
        int pendingApplications,
        boolean accessRestricted
) {
    public static LeaseOverviewSummary restricted() {
        return new LeaseOverviewSummary(0, 0, 0, 0, true);
    }
}
