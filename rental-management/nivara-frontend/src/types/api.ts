// ─── Auth ─────────────────────────────────────────────────────────────────────
export type Role = 'ADMIN' | 'OWNER' | 'MANAGER' | 'TENANT' | 'MAINTENANCE_STAFF';

export interface LoginRequest {
  email: string;
  password: string;
}
export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role?: Role;
}
export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  token: string;
  roles: Role[];
  phone?: string | null;
  emailVerified?: boolean;
  authProvider?: string;
}

export interface OnboardingStatusResponse {
  hasOwner: boolean;
  setupRequired: boolean;
}

export interface FirstOwnerSetupRequest {
  name: string;
  email: string;
  password: string;
  phone?: string;
  businessName?: string;
}

export interface OwnerOnboardingSubmitRequest {
  name: string;
  email: string;
  password?: string;
  phone?: string;
  businessName?: string;
  propertyCount?: number;
  notes?: string;
}

export interface OwnerOnboardingResponse {
  id: number;
  userId?: number | null;
  name: string;
  email: string;
  phone?: string | null;
  businessName?: string | null;
  propertyCount?: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedById?: number | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  notes?: string | null;
  rejectionReason?: string | null;
}

export interface CreateInvitationRequest {
  email: string;
  role: 'MANAGER' | 'MAINTENANCE_STAFF';
  propertyId?: number;
}

export interface InvitationResponse {
  id: number;
  email: string;
  role: 'MANAGER' | 'MAINTENANCE_STAFF';
  propertyId?: number | null;
  propertyName?: string | null;
  invitedById?: number | null;
  invitedByName?: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
  usedAt?: string | null;
  token?: string | null;
  inviteCode?: string | null;
  passcode?: string | null;
}

export interface AcceptInvitationByCodeRequest {
  inviteCode: string;
  passcode: string;
  email?: string;
  name?: string;
  password?: string;
  phone?: string;
  idToken?: string;
}

export interface AcceptInvitationRequest {
  token: string;
  name: string;
  password: string;
  phone?: string;
}

export interface GoogleAuthRequest {
  idToken: string;
  role?: Role;
}

export interface VerifyEmailRequest {
  token: string;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export interface AuthMessageResponse {
  message: string;
  success: boolean;
}
export interface UserProfileResponse {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  role: Role;
  roles: Role[];
}
export interface ProfileUpdateRequest {
  name: string;
  phone?: string | null;
}
export interface SwitchRoleRequest {
  role: Role;
  email?: string;
  currentPassword?: string;
}
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// ─── Property ─────────────────────────────────────────────────────────────────
export interface PropertyRequest {
  name: string;
  address: string;
  propertyType: string;
  description?: string;
  latitude?: number | null;
  longitude?: number | null;
  isPublished?: boolean;
}
export interface PropertyImageResponse {
  id: number;
  fileName: string;
  originalFileName: string;
  contentType: string;
  fileSize: number;
  isCover: boolean;
  displayOrder: number;
  url: string;
  createdAt: string;
}
export interface PropertyMapResponse {
  propertyId: number;
  fileName: string;
  originalFileName: string;
  contentType: string;
  fileSize: number;
  uploadedAt: string;
  url: string;
}
export interface CoordinatesResponse {
  latitude: number;
  longitude: number;
}
export interface PropertyResponse {
  id: number;
  name: string;
  address: string;
  propertyType: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  coverImageUrl?: string | null;
  images?: PropertyImageResponse[];
  minRent?: number | null;
  maxRent?: number | null;
  totalUnits?: number;
  availableUnits?: number;
  latitude?: number | null;
  longitude?: number | null;
  mapFileName?: string | null;
  mapOriginalFileName?: string | null;
  mapContentType?: string | null;
  mapFileSize?: number | null;
  mapUrl?: string | null;
  isPublished?: boolean;
}
export interface ManagerAssignmentResponse {
  managerId: number;
  managerName: string;
  managerEmail: string;
  assignedAt: string;
}
export interface PropertyDetailResponse {
  id: number;
  name: string;
  address: string;
  propertyType: string;
  description?: string;
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  createdAt: string;
  updatedAt: string;
  units: UnitResponse[];
  managers: ManagerAssignmentResponse[];
  coverImageUrl?: string | null;
  images?: PropertyImageResponse[];
  latitude?: number | null;
  longitude?: number | null;
  mapFileName?: string | null;
  mapOriginalFileName?: string | null;
  mapContentType?: string | null;
  mapFileSize?: number | null;
  mapUrl?: string | null;
  isPublished?: boolean;
}
export interface UserSummaryResponse {
  id: number;
  name: string;
  email: string;
  role: string;
}

// ─── Unit ─────────────────────────────────────────────────────────────────────
export interface UnitRequest {
  unitNumber: string;
  unitType: string;
  monthlyRent: number;
  status: string;
}
export interface UnitResponse {
  id: number;
  propertyId: number;
  unitNumber: string;
  unitType: string;
  monthlyRent: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Application ──────────────────────────────────────────────────────────────
export interface ApplicationResponse {
  id: number;
  unitId: number;
  unitNumber: string;
  propertyId: number;
  propertyName: string;
  propertyAddress: string;
  tenantId: number;
  tenantName: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  appliedAt: string;
  reviewedAt?: string;
}

export interface AvailableUnitResponse {
  unitId: number;
  unitNumber: string;
  unitType: string;
  monthlyRent: number;
  status?: string;
  propertyId: number;
  propertyName: string;
  propertyAddress: string;
  propertyType?: string;
  propertyCoverImageUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  propertyMapUrl?: string | null;
}

// ─── Lease ────────────────────────────────────────────────────────────────────
export interface LeaseResponse {
  id: number;
  tenantId: number;
  tenantName: string;
  tenantEmail?: string | null;
  tenantPhone?: string | null;
  unitId: number;
  unitNumber: string;
  propertyId: number;
  propertyName: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  rentDueDay?: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Billing ──────────────────────────────────────────────────────────────────
export type ChargeDisplayStatus = 'UPCOMING' | 'DUE' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';

export interface RentChargeResponse {
  id: number;
  leaseId: number;
  billingPeriod: string;
  amount: number;
  paidAmount?: number;
  outstandingAmount?: number;
  dueDate: string;
  status: 'PENDING' | 'OVERDUE' | 'PAID';
  displayStatus?: ChargeDisplayStatus;
  createdAt: string;
  updatedAt: string;
}
export interface LeaseChargesSummary {
  leaseId: number;
  totalCharged: number;
  totalPaid: number;
  outstandingBalance: number;
  charges: RentChargeResponse[];
}
export interface LedgerEntryResponse {
  id: number;
  leaseId: number;
  entryType: 'RENT_CHARGE' | 'PAYMENT' | 'LATE_FEE' | 'LEASE_EXPIRY_NOTICE' | 'REFUND';
  amount: number;
  description: string;
  rentChargeId?: number;
  paymentId?: number;
  createdAt: string;
}
export interface PaymentRequest {
  rentChargeId: number;
  amount: number;
  paymentMethod: string;
  reference?: string;
  idempotencyKey?: string;
}
export interface PaymentResponse {
  id: number;
  rentChargeId: number;
  leaseId: number;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';
  reference?: string;
  simulated?: boolean;
  gatewayProvider?: string | null;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  refundId?: string | null;
  createdAt: string;
}
export interface PaymentHistoryItemResponse {
  id: number;
  rentChargeId: number;
  leaseId: number;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
  billingPeriod: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';
  reference?: string;
  simulated: boolean;
  gatewayProvider?: string | null;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  refundId?: string | null;
  createdAt: string;
}
export interface RazorpayConfigResponse {
  configured: boolean;
  testMode: boolean;
  demoMode: boolean;
  keyId: string | null;
}
export interface RazorpayOrderRequest {
  rentChargeId: number;
  amount: number;
}
export interface RazorpayOrderResponse {
  keyId: string;
  orderId: string;
  amountPaise: number;
  amountRupees: number;
  currency: string;
  testMode: boolean;
  demoMode: boolean;
  paymentId: number;
  rentChargeId: number;
  propertyName: string;
  unitNumber: string;
  billingPeriod: string;
  tenantName: string;
  tenantEmail: string;
  tenantPhone?: string | null;
}
export interface RazorpayVerifyRequest {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}
export interface LeaseBillingRow {
  leaseId: number;
  tenantName: string;
  propertyName: string;
  unitNumber: string;
  monthlyRent: number;
  rentDueDay: number;
  dueDate?: string | null;
  currentMonthCharge: number;
  amountPaid: number;
  outstandingAmount: number;
  paymentStatus: ChargeDisplayStatus;
  currentChargeId?: number | null;
}
export interface BillingOverviewResponse {
  role: string;
  monthlyRentOrExpected: number;
  currentMonthCharge: number;
  amountPaidThisMonth: number;
  totalOutstanding: number;
  overdueAmount: number;
  partiallyPaidCount: number;
  upcomingDueCount: number;
  nextDueDate?: string | null;
  paymentStatus: ChargeDisplayStatus;
  leases: LeaseBillingRow[];
  charges: RentChargeResponse[];
  payments: PaymentHistoryItemResponse[];
}

// ─── Maintenance ──────────────────────────────────────────────────────────────
export interface MaintenanceResponse {
  id: number;
  unitId: number;
  unitNumber?: string;
  propertyId?: number;
  propertyName?: string;
  tenantId: number;
  tenantName?: string;
  assignedStaffId?: number;
  assignedStaffName?: string;
  description: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  dueAt: string;
  slaBreached: boolean;
  resolvedAt?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Reports ──────────────────────────────────────────────────────────────────
export interface IncomeReportRow {
  propertyId: number;
  propertyName: string;
  propertyAddress: string;
  from?: string;
  to?: string;
  totalIncome: number;
  paymentCount: number;
}
export interface ExpenseReportRow {
  propertyId: number;
  propertyName: string;
  propertyAddress: string;
  from?: string;
  to?: string;
  totalLateFees: number;
  lateFeeCount: number;
}

export interface PropertyOverviewSummary {
  totalProperties: number;
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  occupancyRate: number;
}

export interface IncomeOverviewSummary {
  rentCollected: number;
  outstandingRent: number;
  overdueRent: number;
  lateFeesAssessed: number;
  collectionRate: number;
  paymentCount: number;
  accessRestricted: boolean;
}

export interface LeaseOverviewSummary {
  activeLeases: number;
  expiringSoonLeases: number;
  expiredLeases: number;
  pendingApplications: number;
  accessRestricted: boolean;
}

export interface MaintenanceOverviewSummary {
  openRequests: number;
  awaitingAction: number;
  resolvedRequests: number;
  slaBreachedCount: number;
  avgResolutionTimeHours: number | null;
}

export interface ReportsDashboardOverviewResponse {
  userRole: Role;
  from?: string | null;
  to?: string | null;
  propertyOverview: PropertyOverviewSummary;
  incomeOverview: IncomeOverviewSummary;
  leaseOverview: LeaseOverviewSummary;
  maintenanceOverview: MaintenanceOverviewSummary;
}

export interface PropertyReportItem {
  propertyId: number;
  name: string;
  address: string;
  propertyType: string;
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  occupancyRate: number;
  minRent?: number | null;
  maxRent?: number | null;
}

export interface PropertyReportDetailResponse {
  summary: PropertyOverviewSummary;
  properties: PropertyReportItem[];
}

export interface PropertyIncomeItem {
  propertyId: number;
  propertyName: string;
  propertyAddress: string;
  rentCollected: number;
  paymentCount: number;
  lateFees: number;
}

export interface PaymentReportItem {
  paymentId: number;
  paymentDate: string;
  amount: number;
  paymentMethod: string;
  status: string;
  reference?: string | null;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
}

export interface OutstandingChargeItem {
  chargeId: number;
  billingPeriod: string;
  dueDate: string;
  amount: number;
  status: string;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
}

export interface IncomeReportDetailResponse {
  summary: IncomeOverviewSummary;
  propertyBreakdown: PropertyIncomeItem[];
  recentPayments: PaymentReportItem[];
  outstandingCharges: OutstandingChargeItem[];
}

export interface LeaseReportItem {
  leaseId: number;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
  tenantEmail: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  status: string;
  daysRemaining?: number | null;
}

export interface ApplicationReportItem {
  applicationId: number;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
  appliedAt: string;
  status: string;
}

export interface LeaseReportDetailResponse {
  summary: LeaseOverviewSummary;
  leases: LeaseReportItem[];
  applications: ApplicationReportItem[];
}

export interface MaintenanceReportItem {
  requestId: number;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
  description: string;
  priority: string;
  status: string;
  slaBreached: boolean;
  dueAt?: string | null;
  assignedStaffName?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
  resolutionTimeHours?: number | null;
}

export interface MaintenanceReportDetailResponse {
  summary: MaintenanceOverviewSummary;
  requests: MaintenanceReportItem[];
}

// ─── Rent Reminders & Notifications ──────────────────────────────────────────
export interface RentReminderConfigRequest {
  leaseId: number;
  daysBeforeDue?: number;
  customMessage?: string;
  active?: boolean;
}

export interface RentReminderConfigResponse {
  id: number;
  leaseId: number;
  propertyId: number;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
  daysBeforeDue: number;
  customMessage?: string | null;
  active: boolean;
  monthlyRent: number;
  createdAt: string;
  updatedAt: string;
}

export interface InAppNotificationResponse {
  id: number;
  recipientId: number;
  title: string;
  message: string;
  notificationType: string;
  rentChargeId?: number | null;
  leaseId?: number | null;
  actionUrl?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}
