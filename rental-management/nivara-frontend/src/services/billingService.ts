import api from '../lib/api';
import type {
  BillingOverviewResponse,
  LeaseChargesSummary,
  LedgerEntryResponse,
  PaymentHistoryItemResponse,
  PaymentRequest,
  PaymentResponse,
  RazorpayConfigResponse,
  RazorpayOrderRequest,
  RazorpayOrderResponse,
  RazorpayVerifyRequest,
  RentChargeResponse,
} from '../types/api';

export const billingService = {
  /** Role-aware Rent & Payments overview for Tenant and Owner/Manager */
  getOverview: () =>
    api.get<BillingOverviewResponse>('/billing/overview').then((r) => r.data),

  /** OWNER / MANAGER: create a rent charge for a billing month (yyyy-MM) */
  createCharge: (leaseId: number, billingMonth: string) =>
    api
      .post<RentChargeResponse>(`/leases/${leaseId}/charges`, null, {
        params: { billingMonth },
      })
      .then((r) => r.data),

  /** Ensure current month's rent charge exists so tenant can pay anytime in the month */
  ensureCurrentCharge: (leaseId: number) =>
    api.post<RentChargeResponse>(`/leases/${leaseId}/charges/ensure-current`).then((r) => r.data),

  /** All roles: get charges + balance summary */
  getCharges: (leaseId: number) =>
    api.get<LeaseChargesSummary>(`/leases/${leaseId}/charges`).then((r) => r.data),

  /** All roles: full ledger */
  getLedger: (leaseId: number) =>
    api.get<LedgerEntryResponse[]>(`/leases/${leaseId}/ledger`).then((r) => r.data),

  /** All roles: payment history for a lease */
  getLeasePayments: (leaseId: number) =>
    api.get<PaymentHistoryItemResponse[]>(`/leases/${leaseId}/payments`).then((r) => r.data),

  /** All roles: payment history across authorized leases */
  getMyPayments: () =>
    api.get<PaymentHistoryItemResponse[]>('/payments/my').then((r) => r.data),

  /** TENANT: record a payment */
  recordPayment: (data: PaymentRequest) =>
    api.post<PaymentResponse>('/payments', data).then((r) => r.data),

  getPayment: (paymentId: number) =>
    api.get<PaymentResponse>(`/payments/${paymentId}`).then((r) => r.data),

  /** OWNER / MANAGER: refund a completed payment */
  refundPayment: (paymentId: number) =>
    api.post<PaymentResponse>(`/payments/${paymentId}/refund`).then((r) => r.data),

  /** Razorpay gateway endpoints */
  getRazorpayConfig: () =>
    api.get<RazorpayConfigResponse>('/payments/razorpay/config').then((r) => r.data),

  createRazorpayOrder: (data: RazorpayOrderRequest) =>
    api.post<RazorpayOrderResponse>('/payments/razorpay/orders', data).then((r) => r.data),

  verifyRazorpayPayment: (data: RazorpayVerifyRequest) =>
    api.post<PaymentResponse>('/payments/razorpay/verify', data).then((r) => r.data),

  markRazorpayFailed: (razorpayOrderId: string, reason: string) =>
    api.post<PaymentResponse>('/payments/razorpay/failed', { razorpayOrderId, reason }).then((r) => r.data),

  completeRazorpayDemo: (razorpayOrderId: string, method: string, succeed: boolean) =>
    api.post<PaymentResponse>('/payments/razorpay/demo-complete', { razorpayOrderId, method, succeed }).then((r) => r.data),

  reconcileRazorpayOrder: (orderId: string) =>
    api.post<PaymentResponse>(`/payments/razorpay/reconcile/${orderId}`).then((r) => r.data),

  getPendingReconciliation: () =>
    api.get<PaymentHistoryItemResponse[]>('/payments/razorpay/reconciliation').then((r) => r.data),
};
