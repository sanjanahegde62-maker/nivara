import api from '../lib/api';
import type {
  IncomeReportRow,
  ExpenseReportRow,
  ReportsDashboardOverviewResponse,
  PropertyReportDetailResponse,
  IncomeReportDetailResponse,
  LeaseReportDetailResponse,
  MaintenanceReportDetailResponse,
} from '../types/api';

export const reportService = {
  // Legacy reports
  income: (from?: string, to?: string) =>
    api.get<IncomeReportRow[]>('/reports/income', { params: { from, to } }).then((r) => r.data),

  expenses: (from?: string, to?: string) =>
    api.get<ExpenseReportRow[]>('/reports/expenses', { params: { from, to } }).then((r) => r.data),

  // New interactive dashboard endpoints
  getOverview: (from?: string, to?: string) =>
    api
      .get<ReportsDashboardOverviewResponse>('/reports/overview', {
        params: { from: from || undefined, to: to || undefined },
      })
      .then((r) => r.data),

  getPropertyDetail: () =>
    api.get<PropertyReportDetailResponse>('/reports/details/property').then((r) => r.data),

  getIncomeDetail: (from?: string, to?: string) =>
    api
      .get<IncomeReportDetailResponse>('/reports/details/income', {
        params: { from: from || undefined, to: to || undefined },
      })
      .then((r) => r.data),

  getLeaseDetail: (from?: string, to?: string) =>
    api
      .get<LeaseReportDetailResponse>('/reports/details/lease', {
        params: { from: from || undefined, to: to || undefined },
      })
      .then((r) => r.data),

  getMaintenanceDetail: (from?: string, to?: string) =>
    api
      .get<MaintenanceReportDetailResponse>('/reports/details/maintenance', {
        params: { from: from || undefined, to: to || undefined },
      })
      .then((r) => r.data),
};
