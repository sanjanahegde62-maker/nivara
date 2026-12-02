import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  CreditCard,
  FileText,
  Wrench,
  Calendar,
  Download,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  BarChart2,
  ArrowUpRight,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import { reportService } from '../../services/reportService';
import type {
  ReportsDashboardOverviewResponse,
  PropertyReportDetailResponse,
  IncomeReportDetailResponse,
  LeaseReportDetailResponse,
  MaintenanceReportDetailResponse,
} from '../../types/api';
import PropertyDetailView from '../../components/reports/PropertyDetailView';
import IncomeDetailView from '../../components/reports/IncomeDetailView';
import LeaseDetailView from '../../components/reports/LeaseDetailView';
import MaintenanceDetailView from '../../components/reports/MaintenanceDetailView';

type CategoryKey = 'property' | 'income' | 'lease' | 'maintenance';

interface CategoryConfig {
  key: CategoryKey;
  title: string;
  subtitle: string;
  icon: typeof Building2;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  cardBorder: string;
  hoverBorder: string;
}

const CATEGORIES: CategoryConfig[] = [
  {
    key: 'property',
    title: 'Property Overview',
    subtitle: 'Portfolio occupancy, total units, and physical asset distribution.',
    icon: Building2,
    accentColor: '#172F3B',
    badgeBg: '#edf0e9',
    badgeText: '#172F3B',
    cardBorder: 'border-[#e7e5dc]',
    hoverBorder: 'hover:border-[#172F3B]',
  },
  {
    key: 'income',
    title: 'Income & Payments',
    subtitle: 'Collected rents, outstanding balances, late fees and collection velocity.',
    icon: CreditCard,
    accentColor: '#866e43',
    badgeBg: '#f5f0e5',
    badgeText: '#866e43',
    cardBorder: 'border-[#e7e5dc]',
    hoverBorder: 'hover:border-[#866e43]',
  },
  {
    key: 'lease',
    title: 'Lease & Tenancy',
    subtitle: 'Active agreements, impending expirations, and tenant application pipeline.',
    icon: FileText,
    accentColor: '#526b4d',
    badgeBg: '#edf2e9',
    badgeText: '#526b4d',
    cardBorder: 'border-[#e7e5dc]',
    hoverBorder: 'hover:border-[#526b4d]',
  },
  {
    key: 'maintenance',
    title: 'Maintenance Insights',
    subtitle: 'Open service tickets, SLA compliance, and technician resolution velocity.',
    icon: Wrench,
    accentColor: '#9b4e43',
    badgeBg: '#fbefec',
    badgeText: '#9b4e43',
    cardBorder: 'border-[#e7e5dc]',
    hoverBorder: 'hover:border-[#9b4e43]',
  },
];

export default function ReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rangeError, setRangeError] = useState('');

  // Overview state
  const [overview, setOverview] = useState<ReportsDashboardOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');

  // Active expanded category
  const [activeCategory, setActiveCategory] = useState<CategoryKey | null>(null);

  // Detail responses
  const [propertyDetail, setPropertyDetail] = useState<PropertyReportDetailResponse | null>(null);
  const [incomeDetail, setIncomeDetail] = useState<IncomeReportDetailResponse | null>(null);
  const [leaseDetail, setLeaseDetail] = useState<LeaseReportDetailResponse | null>(null);
  const [maintenanceDetail, setMaintenanceDetail] = useState<MaintenanceReportDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Load dashboard overview
  const loadOverview = useCallback((startDate = from, endDate = to) => {
    if (startDate && endDate && startDate > endDate) {
      setRangeError('The start date must be on or before the end date.');
      return;
    }
    setRangeError('');
    setOverviewLoading(true);
    setOverviewError('');

    reportService
      .getOverview(startDate || undefined, endDate || undefined)
      .then((data) => {
        setOverview(data);
      })
      .catch(() => {
        setOverviewError('Failed to load reports overview. Please try again.');
      })
      .finally(() => setOverviewLoading(false));
  }, [from, to]);

  // Load category detail
  const loadCategoryDetail = useCallback((cat: CategoryKey, startDate = from, endDate = to) => {
    setDetailLoading(true);
    setDetailError('');

    const startParam = startDate || undefined;
    const endParam = endDate || undefined;

    switch (cat) {
      case 'property':
        reportService
          .getPropertyDetail()
          .then(setPropertyDetail)
          .catch(() => setDetailError('Failed to load property details report.'))
          .finally(() => setDetailLoading(false));
        break;
      case 'income':
        reportService
          .getIncomeDetail(startParam, endParam)
          .then(setIncomeDetail)
          .catch(() => setDetailError('Failed to load income details report.'))
          .finally(() => setDetailLoading(false));
        break;
      case 'lease':
        reportService
          .getLeaseDetail(startParam, endParam)
          .then(setLeaseDetail)
          .catch(() => setDetailError('Failed to load lease details report.'))
          .finally(() => setDetailLoading(false));
        break;
      case 'maintenance':
        reportService
          .getMaintenanceDetail(startParam, endParam)
          .then(setMaintenanceDetail)
          .catch(() => setDetailError('Failed to load maintenance details report.'))
          .finally(() => setDetailLoading(false));
        break;
    }
  }, [from, to]);

  // Initial mount load
  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // When active category changes or dates change, fetch detail if expanded
  useEffect(() => {
    if (activeCategory) {
      loadCategoryDetail(activeCategory, from, to);
    }
  }, [activeCategory, from, to, loadCategoryDetail]);

  // Handle ESC key to collapse
  useEffect(() => {
    if (!activeCategory) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCategory(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCategory]);

  // Date range presets
  function applyPreset(preset: '30d' | 'month' | 'quarter' | 'ytd' | 'all') {
    const today = new Date();
    const toStr = today.toISOString().slice(0, 10);
    let fromStr = '';

    if (preset === '30d') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      fromStr = d.toISOString().slice(0, 10);
    } else if (preset === 'month') {
      fromStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
    } else if (preset === 'quarter') {
      const quarterMonth = Math.floor(today.getMonth() / 3) * 3 + 1;
      fromStr = `${today.getFullYear()}-${String(quarterMonth).padStart(2, '0')}-01`;
    } else if (preset === 'ytd') {
      fromStr = `${today.getFullYear()}-01-01`;
    } else if (preset === 'all') {
      fromStr = '';
    }

    setFrom(fromStr);
    setTo(preset === 'all' ? '' : toStr);
    loadOverview(fromStr, preset === 'all' ? '' : toStr);
    if (activeCategory) {
      loadCategoryDetail(activeCategory, fromStr, preset === 'all' ? '' : toStr);
    }
  }

  function handleClearFilters() {
    setFrom('');
    setTo('');
    setRangeError('');
    loadOverview('', '');
    if (activeCategory) {
      loadCategoryDetail(activeCategory, '', '');
    }
  }

  // Export current active category to CSV
  function handleExportCsv() {
    if (!activeCategory) return;
    const nowStr = new Date().toISOString().slice(0, 10);

    const escapeCsv = (str: unknown) => {
      const val = str == null ? '' : String(str);
      return `"${val.replace(/"/g, '""')}"`;
    };

    let filename = `nivara-${activeCategory}-report-${nowStr}.csv`;
    let headers: string[] = [];
    let rows: (string | number)[][] = [];

    if (activeCategory === 'property' && propertyDetail) {
      filename = `nivara-property-portfolio-report-${nowStr}.csv`;
      headers = [
        'Property ID',
        'Property Name',
        'Address',
        'Property Type',
        'Total Units',
        'Occupied Units',
        'Vacant Units',
        'Occupancy Rate (%)',
        'Min Rent (INR)',
        'Max Rent (INR)',
      ];
      rows = propertyDetail.properties.map((p) => [
        p.propertyId,
        p.name,
        p.address,
        p.propertyType,
        p.totalUnits,
        p.occupiedUnits,
        p.vacantUnits,
        p.occupancyRate,
        p.minRent ?? '',
        p.maxRent ?? '',
      ]);
    } else if (activeCategory === 'income' && incomeDetail) {
      filename = `nivara-income-payments-report-${nowStr}.csv`;
      headers = [
        'Payment ID',
        'Payment Date',
        'Amount (INR)',
        'Method',
        'Status',
        'Reference',
        'Property',
        'Unit',
        'Tenant',
      ];
      rows = incomeDetail.recentPayments.map((p) => [
        p.paymentId,
        p.paymentDate,
        p.amount,
        p.paymentMethod,
        p.status,
        p.reference ?? '',
        p.propertyName,
        p.unitNumber,
        p.tenantName,
      ]);
    } else if (activeCategory === 'lease' && leaseDetail) {
      filename = `nivara-lease-tenancy-report-${nowStr}.csv`;
      headers = [
        'Lease ID',
        'Property',
        'Unit',
        'Tenant Name',
        'Tenant Email',
        'Start Date',
        'End Date',
        'Monthly Rent (INR)',
        'Status',
        'Days Remaining',
      ];
      rows = leaseDetail.leases.map((l) => [
        l.leaseId,
        l.propertyName,
        l.unitNumber,
        l.tenantName,
        l.tenantEmail,
        l.startDate,
        l.endDate,
        l.monthlyRent,
        l.status,
        l.daysRemaining ?? '',
      ]);
    } else if (activeCategory === 'maintenance' && maintenanceDetail) {
      filename = `nivara-maintenance-insights-report-${nowStr}.csv`;
      headers = [
        'Request ID',
        'Property',
        'Unit',
        'Tenant',
        'Description',
        'Priority',
        'Status',
        'SLA Breached',
        'Assigned Staff',
        'Created At',
        'Resolved At',
        'Resolution Hours',
      ];
      rows = maintenanceDetail.requests.map((r) => [
        r.requestId,
        r.propertyName,
        r.unitNumber,
        r.tenantName,
        r.description,
        r.priority,
        r.status,
        r.slaBreached ? 'YES' : 'NO',
        r.assignedStaffName ?? 'Unassigned',
        r.createdAt,
        r.resolvedAt ?? '',
        r.resolutionTimeHours ?? '',
      ]);
    }

    if (headers.length === 0 || rows.length === 0) return;

    const csvContent = [
      headers.map(escapeCsv).join(','),
      ...rows.map((row) => row.map(escapeCsv).join(',')),
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Render metrics preview for the collapsed cards
  function renderMetricsPreview(catKey: CategoryKey) {
    if (!overview) return null;

    if (catKey === 'property') {
      const p = overview.propertyOverview;
      return (
        <div className="mt-3 space-y-1">
          <p className="font-display text-2xl font-bold text-[#172F3B] tracking-tight">
            {p.totalUnits} <span className="text-sm font-normal text-[#738080]">units</span>
          </p>
          <div className="flex items-center gap-2 pt-1">
            <span className="rounded bg-[#edf0e9] px-2 py-0.5 text-[11px] font-semibold text-[#526b4d]">
              {p.occupancyRate}% Occupied
            </span>
            <span className="text-xs text-[#738080]">
              {p.occupiedUnits} occ · {p.vacantUnits} vac
            </span>
          </div>
        </div>
      );
    }

    if (catKey === 'income') {
      const inc = overview.incomeOverview;
      if (inc.accessRestricted) {
        return (
          <div className="mt-3">
            <p className="text-sm font-medium text-[#866e43]">Financial Access Restricted</p>
            <p className="text-xs text-[#738080] mt-0.5">Visible to owners, managers & tenants</p>
          </div>
        );
      }
      return (
        <div className="mt-3 space-y-1">
          <p className="font-display text-2xl font-bold text-[#172F3B] tracking-tight">
            ₹{Number(inc.rentCollected).toLocaleString()}
          </p>
          <div className="flex items-center gap-2 pt-1">
            <span className="rounded bg-[#f5f0e5] px-2 py-0.5 text-[11px] font-semibold text-[#866e43]">
              {inc.collectionRate}% Collected
            </span>
            <span className="text-xs text-[#738080]">
              ₹{Number(inc.outstandingRent).toLocaleString()} pending
            </span>
          </div>
        </div>
      );
    }

    if (catKey === 'lease') {
      const l = overview.leaseOverview;
      if (l.accessRestricted) {
        return (
          <div className="mt-3">
            <p className="text-sm font-medium text-[#526b4d]">Lease Details Restricted</p>
            <p className="text-xs text-[#738080] mt-0.5">Protected operational tenancy data</p>
          </div>
        );
      }
      return (
        <div className="mt-3 space-y-1">
          <p className="font-display text-2xl font-bold text-[#172F3B] tracking-tight">
            {l.activeLeases} <span className="text-sm font-normal text-[#738080]">active</span>
          </p>
          <div className="flex items-center gap-2 pt-1">
            {l.expiringSoonLeases > 0 ? (
              <span className="rounded bg-[#fbefec] px-2 py-0.5 text-[11px] font-semibold text-[#9b4e43]">
                {l.expiringSoonLeases} expiring in 30d
              </span>
            ) : (
              <span className="rounded bg-[#edf2e9] px-2 py-0.5 text-[11px] font-semibold text-[#526b4d]">
                All leases stable
              </span>
            )}
            <span className="text-xs text-[#738080]">
              {l.pendingApplications} applications
            </span>
          </div>
        </div>
      );
    }

    if (catKey === 'maintenance') {
      const m = overview.maintenanceOverview;
      return (
        <div className="mt-3 space-y-1">
          <p className="font-display text-2xl font-bold text-[#172F3B] tracking-tight">
            {m.openRequests} <span className="text-sm font-normal text-[#738080]">open tickets</span>
          </p>
          <div className="flex items-center gap-2 pt-1">
            <span className="rounded bg-[#edf2e9] px-2 py-0.5 text-[11px] font-semibold text-[#526b4d]">
              {m.resolvedRequests} resolved
            </span>
            <span className="text-xs text-[#738080]">
              {m.avgResolutionTimeHours != null
                ? `${m.avgResolutionTimeHours}h avg`
                : `${m.slaBreachedCount} breaches`}
            </span>
          </div>
        </div>
      );
    }

    return null;
  }

  // Active category config
  const activeCfg = CATEGORIES.find((c) => c.key === activeCategory);
  const secondaryCategories = CATEGORIES.filter((c) => c.key !== activeCategory);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Reports"
        description="Understand your properties, finances, leases and maintenance."
      />

      {/* Date Range Controls & Presets */}
      <div className="border border-[#e7e5dc] bg-white p-4 sm:p-5 rounded-2xl shadow-sm transition-all">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3 sm:gap-4">
            <div className="flex items-center gap-2 text-[#52666b] pb-2 font-medium">
              <Calendar size={18} className="text-[#526b4d]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[#738080]">
                Date Range
              </span>
            </div>

            <div>
              <label htmlFor="report-from" className="mb-1 block text-xs font-semibold text-[#52666b]">
                From
              </label>
              <input
                id="report-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="h-10 rounded-lg border border-[#d9ded9] bg-white px-3 text-xs text-[#172F3B] focus:border-[#526b4d] focus:outline-none focus:ring-1 focus:ring-[#526b4d]"
              />
            </div>

            <div>
              <label htmlFor="report-to" className="mb-1 block text-xs font-semibold text-[#52666b]">
                To
              </label>
              <input
                id="report-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="h-10 rounded-lg border border-[#d9ded9] bg-white px-3 text-xs text-[#172F3B] focus:border-[#526b4d] focus:outline-none focus:ring-1 focus:ring-[#526b4d]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  loadOverview();
                  if (activeCategory) loadCategoryDetail(activeCategory);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#172F3B] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#526b4d]"
              >
                <BarChart2 size={15} /> Generate
              </button>

              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#d9ded9] px-3 text-xs font-semibold text-[#52666b] transition hover:bg-[#faf9f5] hover:text-[#172F3B]"
                title="Reset to all-time"
              >
                <RotateCcw size={13} /> Clear
              </button>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 lg:pt-0">
            <span className="text-[11px] font-semibold text-[#899390] uppercase tracking-wider mr-1">
              Presets:
            </span>
            <button
              onClick={() => applyPreset('30d')}
              className="rounded-full border border-[#d9ded9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52666b] hover:border-[#526b4d] hover:bg-[#faf9f5]"
            >
              Last 30 Days
            </button>
            <button
              onClick={() => applyPreset('month')}
              className="rounded-full border border-[#d9ded9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52666b] hover:border-[#526b4d] hover:bg-[#faf9f5]"
            >
              This Month
            </button>
            <button
              onClick={() => applyPreset('quarter')}
              className="rounded-full border border-[#d9ded9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52666b] hover:border-[#526b4d] hover:bg-[#faf9f5]"
            >
              This Quarter
            </button>
            <button
              onClick={() => applyPreset('ytd')}
              className="rounded-full border border-[#d9ded9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52666b] hover:border-[#526b4d] hover:bg-[#faf9f5]"
            >
              Year to Date
            </button>
            <button
              onClick={() => applyPreset('all')}
              className="rounded-full border border-[#d9ded9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52666b] hover:border-[#526b4d] hover:bg-[#faf9f5]"
            >
              All Time
            </button>
          </div>
        </div>

        {rangeError && (
          <p role="alert" className="mt-3 text-xs font-medium text-[#9b4e43]">
            {rangeError}
          </p>
        )}
      </div>

      {overviewLoading && <LoadingSpinner />}
      {overviewError && <ErrorMessage message={overviewError} onRetry={() => loadOverview()} />}

      {/* ─── EXPANDABLE DASHBOARD INTERACTION (References 1 & 2 inspired) ─── */}
      {!overviewLoading && !overviewError && overview && (
        <div className="space-y-6">
          <AnimatePresence mode="popLayout">
            {/* ─── EXPANDED PRIMARY FOCUS HERO CARD ─── */}
            {activeCategory && activeCfg && (
              <motion.div
                key={`expanded-${activeCategory}`}
                layoutId={`card-${activeCategory}`}
                initial={{ opacity: 0, scale: 0.98, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: 15 }}
                transition={{ type: 'spring', damping: 24, stiffness: 280 }}
                className="rounded-3xl border border-[#dcdad0] bg-white p-6 sm:p-8 shadow-xl relative overflow-hidden"
              >
                {/* Top Action Bar */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-[#eeece6] pb-6">
                  <div className="flex items-start gap-4">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm"
                      style={{ backgroundColor: activeCfg.badgeBg, color: activeCfg.accentColor }}
                    >
                      <activeCfg.icon size={26} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                          style={{ backgroundColor: activeCfg.badgeBg, color: activeCfg.accentColor }}
                        >
                          Detailed Report
                        </span>
                        <span className="text-xs text-[#738080]">
                          {from || to
                            ? `Filtered: ${from || 'Beginning'} → ${to || 'Present'}`
                            : 'All-time cumulative view'}
                        </span>
                      </div>
                      <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#172F3B] mt-1">
                        {activeCfg.title}
                      </h2>
                      <p className="text-xs text-[#738080] mt-1 max-w-xl">{activeCfg.subtitle}</p>
                    </div>
                  </div>

                  {/* Actions: Collapse / Back & Export CSV */}
                  <div className="flex items-center gap-2 self-start">
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#d9ded9] bg-white px-3.5 py-2 text-xs font-semibold text-[#172F3B] shadow-sm transition hover:bg-[#faf9f5] hover:border-[#526b4d]"
                      title="Export real records to CSV"
                    >
                      <Download size={14} className="text-[#526b4d]" /> Export CSV
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveCategory(null)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#172F3B] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#284653]"
                      title="Return to 4-card overview"
                    >
                      <ChevronLeft size={15} /> All Reports
                    </button>
                  </div>
                </div>

                {/* Key Summary Badges Bar */}
                <div className="my-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {activeCategory === 'property' && (
                    <>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Total Units</p>
                        <p className="font-display text-xl font-bold text-[#172F3B] mt-0.5">
                          {overview.propertyOverview.totalUnits}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Occupied</p>
                        <p className="font-display text-xl font-bold text-[#526b4d] mt-0.5">
                          {overview.propertyOverview.occupiedUnits}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Vacant</p>
                        <p className="font-display text-xl font-bold text-[#866e43] mt-0.5">
                          {overview.propertyOverview.vacantUnits}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Occupancy Rate</p>
                        <p className="font-display text-xl font-bold text-[#172F3B] mt-0.5">
                          {overview.propertyOverview.occupancyRate}%
                        </p>
                      </div>
                    </>
                  )}

                  {activeCategory === 'income' && (
                    <>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Collected (Period)</p>
                        <p className="font-display text-xl font-bold text-[#526b4d] mt-0.5">
                          ₹{Number(overview.incomeOverview.rentCollected).toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Outstanding</p>
                        <p className="font-display text-xl font-bold text-[#866e43] mt-0.5">
                          ₹{Number(overview.incomeOverview.outstandingRent).toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Overdue</p>
                        <p className="font-display text-xl font-bold text-[#9b4e43] mt-0.5">
                          ₹{Number(overview.incomeOverview.overdueRent).toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Late Fees Assessed</p>
                        <p className="font-display text-xl font-bold text-[#172F3B] mt-0.5">
                          ₹{Number(overview.incomeOverview.lateFeesAssessed).toLocaleString()}
                        </p>
                      </div>
                    </>
                  )}

                  {activeCategory === 'lease' && (
                    <>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Active Leases</p>
                        <p className="font-display text-xl font-bold text-[#526b4d] mt-0.5">
                          {overview.leaseOverview.activeLeases}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Expiring in 30 Days</p>
                        <p className="font-display text-xl font-bold text-[#9b4e43] mt-0.5">
                          {overview.leaseOverview.expiringSoonLeases}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Expired / Terminated</p>
                        <p className="font-display text-xl font-bold text-[#738080] mt-0.5">
                          {overview.leaseOverview.expiredLeases}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Pending Applications</p>
                        <p className="font-display text-xl font-bold text-[#866e43] mt-0.5">
                          {overview.leaseOverview.pendingApplications}
                        </p>
                      </div>
                    </>
                  )}

                  {activeCategory === 'maintenance' && (
                    <>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Open Requests</p>
                        <p className="font-display text-xl font-bold text-[#9b4e43] mt-0.5">
                          {overview.maintenanceOverview.openRequests}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Awaiting Action</p>
                        <p className="font-display text-xl font-bold text-[#866e43] mt-0.5">
                          {overview.maintenanceOverview.awaitingAction}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Resolved in Period</p>
                        <p className="font-display text-xl font-bold text-[#526b4d] mt-0.5">
                          {overview.maintenanceOverview.resolvedRequests}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#faf9f5] border border-[#eeece6] p-3 text-center">
                        <p className="text-[10px] uppercase font-semibold text-[#738080]">Avg Resolution</p>
                        <p className="font-display text-xl font-bold text-[#172F3B] mt-0.5">
                          {overview.maintenanceOverview.avgResolutionTimeHours != null
                            ? `${overview.maintenanceOverview.avgResolutionTimeHours}h`
                            : '—'}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {/* Detailed Table / Content */}
                <div className="mt-4">
                  {detailLoading && <LoadingSpinner />}
                  {detailError && (
                    <ErrorMessage
                      message={detailError}
                      onRetry={() => activeCategory && loadCategoryDetail(activeCategory)}
                    />
                  )}

                  {!detailLoading && !detailError && (
                    <>
                      {activeCategory === 'property' && propertyDetail && (
                        <PropertyDetailView data={propertyDetail} />
                      )}
                      {activeCategory === 'income' && incomeDetail && (
                        <IncomeDetailView data={incomeDetail} />
                      )}
                      {activeCategory === 'lease' && leaseDetail && (
                        <LeaseDetailView data={leaseDetail} />
                      )}
                      {activeCategory === 'maintenance' && maintenanceDetail && (
                        <MaintenanceDetailView data={maintenanceDetail} />
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ─── CARDS GRID (Reference 1: 4-card overview; Reference 2: 3-column row when 1 is expanded) ─── */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#738080]">
                {activeCategory ? 'Switch to another report' : 'Report Categories (Click to explore details)'}
              </h3>
              {activeCategory && (
                <button
                  type="button"
                  onClick={() => setActiveCategory(null)}
                  className="text-xs font-semibold text-[#526b4d] hover:underline"
                >
                  Expand all 4 cards overview
                </button>
              )}
            </div>

            <motion.div
              layout
              className={`grid gap-4 sm:gap-5 transition-all ${
                activeCategory
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {(activeCategory ? secondaryCategories : CATEGORIES).map((cat) => {
                const isSelected = activeCategory === cat.key;
                const IconComponent = cat.icon;

                return (
                  <motion.div
                    key={cat.key}
                    layoutId={`card-${cat.key}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveCategory(cat.key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveCategory(cat.key);
                      }
                    }}
                    whileHover={{ scale: 1.015, y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    transition={{ type: 'spring', damping: 20, stiffness: 300 }}
                    className={`group relative flex flex-col justify-between rounded-2xl border bg-white p-5 sm:p-6 shadow-sm cursor-pointer transition-all ${
                      isSelected
                        ? 'border-[#172F3B] ring-2 ring-[#172F3B]/20'
                        : `${cat.cardBorder} ${cat.hoverBorder} hover:shadow-md`
                    }`}
                  >
                    <div>
                      {/* Top Header of the card */}
                      <div className="flex items-start justify-between gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs transition-transform duration-300 group-hover:scale-105"
                          style={{ backgroundColor: cat.badgeBg, color: cat.accentColor }}
                        >
                          <IconComponent size={20} />
                        </div>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#faf9f5] text-[#899390] transition group-hover:bg-[#172F3B] group-hover:text-white">
                          <ChevronRight size={14} />
                        </span>
                      </div>

                      {/* Title & Description */}
                      <div className="mt-3.5">
                        <h4 className="font-display text-lg font-semibold text-[#172F3B] leading-tight">
                          {cat.title}
                        </h4>
                        {!activeCategory && (
                          <p className="mt-1 text-xs text-[#738080] line-clamp-2 leading-relaxed">
                            {cat.subtitle}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Metric preview */}
                    <div className="pt-3 border-t border-[#f2f0ea] mt-4">
                      {renderMetricsPreview(cat.key)}

                      <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-[#526b4d] group-hover:translate-x-0.5 transition-transform">
                        <span>{activeCategory ? 'Switch report' : 'View report'}</span>
                        <ArrowUpRight size={12} />
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          </div>
        </div>
      )}
    </div>
  );
}
