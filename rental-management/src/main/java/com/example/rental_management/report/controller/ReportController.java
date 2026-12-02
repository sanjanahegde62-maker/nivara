package com.example.rental_management.report.controller;

import com.example.rental_management.report.dto.*;
import com.example.rental_management.report.service.ReportService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/**
 * Reporting endpoints.
 *
 * All endpoints require JWT authentication (enforced by SecurityConfig).
 * Row-level authorization is delegated to ReportService.
 *
 * Dashboard Endpoints:
 *   GET /reports/overview
 *   GET /reports/details/property
 *   GET /reports/details/income
 *   GET /reports/details/lease
 *   GET /reports/details/maintenance
 *
 * Legacy Endpoints:
 *   GET /reports/income
 *   GET /reports/expenses
 */
@RestController
@RequestMapping("/reports")
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    /**
     * Dashboard overview of the 4 report categories:
     * Property Overview, Income & Payments, Lease & Tenancy, Maintenance Insights.
     */
    @GetMapping("/overview")
    public ResponseEntity<ReportsDashboardOverviewResponse> getOverview(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new IllegalArgumentException("Start date cannot be after end date");
        }
        return ResponseEntity.ok(reportService.getDashboardOverview(from, to));
    }

    /**
     * Category A: Property Overview Detail (portfolio summary & property list).
     */
    @GetMapping("/details/property")
    public ResponseEntity<PropertyReportDetailResponse> getPropertyDetail() {
        return ResponseEntity.ok(reportService.getPropertyReportDetail());
    }

    /**
     * Category B: Income & Payments Detail (financial summary, property breakdown, payments, charges).
     */
    @GetMapping("/details/income")
    public ResponseEntity<IncomeReportDetailResponse> getIncomeDetail(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new IllegalArgumentException("Start date cannot be after end date");
        }
        return ResponseEntity.ok(reportService.getIncomeReportDetail(from, to));
    }

    /**
     * Category C: Lease & Tenancy Detail (lease summary, lease list, applications).
     */
    @GetMapping("/details/lease")
    public ResponseEntity<LeaseReportDetailResponse> getLeaseDetail(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new IllegalArgumentException("Start date cannot be after end date");
        }
        return ResponseEntity.ok(reportService.getLeaseReportDetail(from, to));
    }

    /**
     * Category D: Maintenance Insights Detail (maintenance summary, request list with SLAs).
     */
    @GetMapping("/details/maintenance")
    public ResponseEntity<MaintenanceReportDetailResponse> getMaintenanceDetail(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new IllegalArgumentException("Start date cannot be after end date");
        }
        return ResponseEntity.ok(reportService.getMaintenanceReportDetail(from, to));
    }

    /**
     * Legacy Income report — total rent payments received, grouped by property.
     */
    @GetMapping("/income")
    public ResponseEntity<List<IncomeReportRow>> incomeReport(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(reportService.getIncomeReport(from, to));
    }

    /**
     * Legacy Expense report — total late fees assessed, grouped by property.
     */
    @GetMapping("/expenses")
    public ResponseEntity<List<ExpenseReportRow>> expenseReport(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(reportService.getExpenseReport(from, to));
    }
}
