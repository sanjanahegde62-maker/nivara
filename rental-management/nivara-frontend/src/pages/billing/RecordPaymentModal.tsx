import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { billingService } from '../../services/billingService';
import { loadRazorpayCheckout } from '../../lib/razorpay';
import type { PaymentResponse, RazorpayConfigResponse } from '../../types/api';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';
import {
  CreditCard,
  Banknote,
  Building2,
  Smartphone,
  FileText,
  CheckCircle2,
  Info,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import AppDropdown from '../../components/ui/AppDropdown';

interface Props {
  rentChargeId: number;
  billingPeriod?: string;
  totalAmount?: number;
  paidAmount?: number;
  outstandingAmount?: number;
  onClose: () => void;
  onRecorded: () => void;
}

export default function RecordPaymentModal({
  rentChargeId,
  billingPeriod,
  totalAmount,
  paidAmount = 0,
  outstandingAmount,
  onClose,
  onRecorded,
}: Props) {
  const [gatewayConfig, setGatewayConfig] = useState<RazorpayConfigResponse | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [serverError, setServerError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [processingGateway, setProcessingGateway] = useState(false);
  const [demoOrder, setDemoOrder] = useState<{ orderId: string; amountRupees: number; propertyName: string; unitNumber: string; billingPeriod: string } | null>(null);
  const [demoMethod, setDemoMethod] = useState('UPI');
  const [lastOrderId, setLastOrderId] = useState<string | null>(null);
  const [pendingData, setPendingData] = useState<{ amount: number; paymentMethod: string; reference?: string } | null>(null);
  const [receipt, setReceipt] = useState<PaymentResponse | null>(null);

  const idempotencyKey = useMemo(
    () => `pay-${rentChargeId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    [rentChargeId]
  );

  useEffect(() => {
    billingService
      .getRazorpayConfig()
      .then(setGatewayConfig)
      .catch(() => setGatewayConfig({ configured: false, testMode: false, demoMode: false, keyId: null }))
      .finally(() => setLoadingConfig(false));
  }, []);

  const schema = useMemo(() => {
    const base = z.object({
      amount: z.coerce.number().min(1, 'Amount must be greater than 0'),
      paymentMethod: z.string().min(1, 'Payment method is required'),
      reference: z.string().optional(),
    });
    if (outstandingAmount !== undefined && outstandingAmount > 0) {
      return base.refine((d) => d.amount <= outstandingAmount, {
        message: `Amount cannot exceed remaining balance of ₹${outstandingAmount.toLocaleString()}`,
        path: ['amount'],
      });
    }
    return base;
  }, [outstandingAmount]);

  type FormData = z.infer<typeof schema>;

  const {
    setValue,
    watch,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: outstandingAmount && outstandingAmount > 0 ? outstandingAmount : undefined,
      paymentMethod: 'UPI',
    },
  });

  const selectedPaymentMethod = watch('paymentMethod');
  const enteredAmount = watch('amount');

  async function handlePayWithRazorpay(data: FormData) {
    setServerError('');
    setProcessingGateway(true);
    try {
      const order = await billingService.createRazorpayOrder({
        rentChargeId,
        amount: data.amount,
      });
      setLastOrderId(order.orderId);

      if (order.demoMode) {
        setDemoOrder({
          orderId: order.orderId,
          amountRupees: order.amountRupees,
          propertyName: order.propertyName,
          unitNumber: order.unitNumber,
          billingPeriod: order.billingPeriod,
        });
        setProcessingGateway(false);
        return;
      }

      const loaded = await loadRazorpayCheckout();
      if (!loaded || !window.Razorpay) {
        setServerError('Could not load Razorpay Checkout script. Please check your connection.');
        setProcessingGateway(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'Nivara',
        description: `Rent for ${order.propertyName} · Unit ${order.unitNumber} (${order.billingPeriod})`,
        order_id: order.orderId,
        prefill: {
          name: order.tenantName,
          email: order.tenantEmail,
          contact: order.tenantPhone ?? undefined,
        },
        theme: { color: '#172F3B' },
        handler: async (resp) => {
          try {
            const verified = await billingService.verifyRazorpayPayment({
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            });
            setReceipt(verified);
          } catch (err: unknown) {
            const msg =
              (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
              'Payment verification failed. Use "Check payment status" to reconcile.';
            setServerError(msg);
          } finally {
            setProcessingGateway(false);
          }
        },
        modal: {
          ondismiss: () => {
            void billingService
              .markRazorpayFailed(order.orderId, 'Checkout closed before completion')
              .catch(() => {});
            setServerError('Payment was cancelled. Your rent balance has not changed — you can retry anytime.');
            setProcessingGateway(false);
          },
        },
      });

      rzp.on('payment.failed', (resp) => {
        const desc = resp?.error?.description ?? 'Payment failed at gateway';
        void billingService.markRazorpayFailed(order.orderId, desc).catch(() => {});
        setServerError(`Payment failed: ${desc}. You can retry safely.`);
        setProcessingGateway(false);
      });

      rzp.open();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Could not initiate Razorpay checkout.';
      setServerError(msg);
      setProcessingGateway(false);
    }
  }

  async function handleDemoOutcome(succeed: boolean) {
    if (!demoOrder) return;
    setProcessingGateway(true);
    setServerError('');
    try {
      const res = await billingService.completeRazorpayDemo(demoOrder.orderId, demoMethod, succeed);
      setDemoOrder(null);
      if (res.status === 'COMPLETED') {
        setReceipt(res);
      } else {
        setServerError('Demo payment failed. Your rent balance has not changed — you can retry anytime.');
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Demo payment could not be completed.';
      setServerError(msg);
      setDemoOrder(null);
    } finally {
      setProcessingGateway(false);
    }
  }

  async function handleReconcileLastOrder() {
    if (!lastOrderId) return;
    setServerError('');
    setProcessingGateway(true);
    try {
      const reconciled = await billingService.reconcileRazorpayOrder(lastOrderId);
      if (reconciled.status === 'COMPLETED') {
        setReceipt(reconciled);
      } else {
        setServerError(`Gateway status is currently ${reconciled.status}. You may retry payment.`);
      }
    } catch {
      setServerError('Could not reconcile order status right now.');
    } finally {
      setProcessingGateway(false);
    }
  }

  function handleReviewManual(data: FormData) {
    setServerError('');
    setPendingData(data);
    setConfirming(true);
  }

  async function handleConfirmManualPayment() {
    if (!pendingData) return;
    setServerError('');
    try {
      const res = await billingService.recordPayment({
        rentChargeId,
        amount: pendingData.amount,
        paymentMethod: pendingData.paymentMethod,
        reference: pendingData.reference?.trim() || undefined,
        idempotencyKey,
      });
      setReceipt(res);
      setConfirming(false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Payment could not be recorded.';
      setServerError(msg);
      setConfirming(false);
    }
  }

  const useRazorpay = Boolean(gatewayConfig?.configured);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) (receipt ? onRecorded : onClose)(); }}>
      <DialogContent className="max-w-md p-5 sm:p-6">
        <DialogHeader className="mb-4 border-b border-[#eeece6] pb-3 pr-8 dark:border-[#2c313d]">
          <DialogTitle>
            {receipt ? 'Payment receipt' : confirming ? 'Confirm rent payment' : 'Pay rent'}
          </DialogTitle>
          {billingPeriod && (
            <DialogDescription>Billing period: {billingPeriod}</DialogDescription>
          )}
        </DialogHeader>
        <DialogClose onClick={receipt ? onRecorded : onClose} />

        {receipt ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 border border-[#d5e0d0] bg-[#f1f5ee] p-3.5 text-sm text-[#526b4b]">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">
                  {receipt.simulated ? 'Manual payment recorded' : 'Payment verified & confirmed'}
                </p>
                <p className="text-xs mt-0.5">
                  {receipt.simulated
                    ? 'Recorded as a manual/simulated rent payment (not processed via a live bank gateway).'
                    : 'Verified with Razorpay and applied to your lease balance.'}
                </p>
              </div>
            </div>
            <div className="space-y-2 border border-[#e7e5dc] bg-[#faf9f5] p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[#738080]">Receipt ID</span>
                <span className="font-semibold text-[#172F3B]">#{receipt.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#738080]">Amount paid</span>
                <span className="font-semibold text-[#172F3B]">₹{Number(receipt.amount).toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#738080]">Method</span>
                <span className="font-medium text-[#172F3B]">{receipt.paymentMethod}</span>
              </div>
              {receipt.gatewayPaymentId && (
                <div className="flex justify-between">
                  <span className="text-[#738080]">Gateway Payment ID</span>
                  <span className="font-mono text-xs text-[#172F3B]">{receipt.gatewayPaymentId}</span>
                </div>
              )}
              {receipt.gatewayOrderId && (
                <div className="flex justify-between">
                  <span className="text-[#738080]">Order ID</span>
                  <span className="font-mono text-xs text-[#172F3B]">{receipt.gatewayOrderId}</span>
                </div>
              )}
              {receipt.reference && !receipt.gatewayPaymentId && (
                <div className="flex justify-between">
                  <span className="text-[#738080]">Reference</span>
                  <span className="font-medium text-[#172F3B]">{receipt.reference}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#738080]">Status</span>
                <span className="font-semibold text-[#526b4b]">{receipt.status}</span>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onRecorded}
                className="h-10 bg-[#172F3B] px-5 text-sm font-semibold text-white transition hover:bg-[#284653]"
              >
                Done
              </button>
            </div>
          </div>
        ) : demoOrder ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between border border-[#d5e0d0] bg-[#172F3B] px-4 py-3 text-white">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#9aaa91]">Razorpay Demo Checkout</p>
                <p className="font-display text-lg font-medium">Nivara Rent</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-white/70">Order {demoOrder.orderId.slice(0, 16)}…</p>
                <p className="font-display text-xl font-semibold">₹{Number(demoOrder.amountRupees).toLocaleString()}</p>
              </div>
            </div>
            <p className="text-xs text-[#738080]">
              {demoOrder.propertyName} · Unit {demoOrder.unitNumber} · {demoOrder.billingPeriod}
            </p>
            <div>
              <AppDropdown<string>
                label="Choose demo payment method"
                value={demoMethod}
                options={[
                  { value: 'UPI', label: 'UPI (GPay / PhonePe / QR)', icon: Smartphone },
                  { value: 'CARD', label: 'Credit / Debit Card', icon: CreditCard },
                  { value: 'NETBANKING', label: 'NetBanking', icon: Building2 },
                ]}
                onChange={setDemoMethod}
              />
            </div>
            <div className="flex items-start gap-2 border border-[#eadfc9] bg-[#faf5e9] p-3 text-xs text-[#806c43]">
              <Info size={14} className="mt-0.5 shrink-0" />
              <span>Demo Mode: Simulates Razorpay Checkout without charging real funds.</span>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={processingGateway}
                onClick={() => {
                  void billingService.markRazorpayFailed(demoOrder.orderId, 'Checkout cancelled').catch(() => {});
                  setDemoOrder(null);
                  setServerError('Payment was cancelled. Your rent balance has not changed.');
                }}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processingGateway}
                onClick={() => handleDemoOutcome(false)}
                className="border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                Simulate Failure
              </button>
              <button
                type="button"
                disabled={processingGateway}
                onClick={() => handleDemoOutcome(true)}
                className="h-9 bg-[#172F3B] px-4 text-xs font-semibold text-white hover:bg-[#284653] disabled:opacity-60"
              >
                {processingGateway ? 'Verifying…' : `Simulate Success (₹${Number(demoOrder.amountRupees).toLocaleString()})`}
              </button>
            </div>
          </div>
        ) : confirming && pendingData ? (
          <div className="space-y-4">
            <div className="border border-[#e7e5dc] bg-[#faf9f5] p-4 text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-[#738080]">Amount to record</span>
                <span className="font-display text-lg font-semibold text-[#172F3B]">
                  ₹{Number(pendingData.amount).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#738080]">Payment method</span>
                <span className="font-medium text-[#172F3B]">{pendingData.paymentMethod}</span>
              </div>
              {pendingData.reference && (
                <div className="flex justify-between">
                  <span className="text-[#738080]">Reference</span>
                  <span className="font-medium text-[#172F3B]">{pendingData.reference}</span>
                </div>
              )}
              {outstandingAmount !== undefined && (
                <div className="flex justify-between border-t border-[#eeece6] pt-2">
                  <span className="text-[#738080]">Remaining after payment</span>
                  <span className="font-semibold text-[#172F3B]">
                    ₹{Math.max(0, outstandingAmount - pendingData.amount).toLocaleString()}
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-start gap-2 border border-[#eadfc9] bg-[#faf5e9] p-3 text-xs text-[#806c43]">
              <Info size={15} className="mt-0.5 shrink-0" />
              <span>
                This records a manual/simulated rent payment against your lease balance. No external card or UPI gateway charge is initiated.
              </span>
            </div>
            {serverError && (
              <div className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {serverError}
              </div>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={isSubmitting}
                className="btn-secondary"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleConfirmManualPayment}
                disabled={isSubmitting}
                className="h-10 bg-[#172F3B] px-5 text-sm font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60"
              >
                {isSubmitting ? 'Recording…' : 'Confirm & Record'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {totalAmount !== undefined && outstandingAmount !== undefined && (
              <div className="mb-4 grid grid-cols-3 gap-2 border border-[#e7e5dc] bg-[#faf9f5] p-3 text-center text-xs">
                <div>
                  <p className="text-[#738080]">Total</p>
                  <p className="font-semibold text-[#172F3B]">₹{Number(totalAmount).toLocaleString()}</p>
                </div>
                <div className="border-x border-[#e7e5dc]">
                  <p className="text-[#738080]">Paid</p>
                  <p className="font-semibold text-[#526b4b]">₹{Number(paidAmount).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[#738080]">Remaining</p>
                  <p className="font-semibold text-[#9b4e43]">₹{Number(outstandingAmount).toLocaleString()}</p>
                </div>
              </div>
            )}

            {!loadingConfig && useRazorpay && (
              <div className="mb-4 flex items-center justify-between border border-[#d5e0d0] bg-[#f1f5ee] px-3 py-2 text-xs text-[#526b4b]">
                <span className="flex items-center gap-1.5 font-medium">
                  <ShieldCheck size={15} /> Razorpay Secure Checkout (UPI, Cards, NetBanking)
                </span>
                {gatewayConfig?.demoMode ? (
                  <span className="rounded bg-[#172F3B] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    DEMO MODE
                  </span>
                ) : gatewayConfig?.testMode ? (
                  <span className="rounded bg-[#172F3B] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    TEST MODE
                  </span>
                ) : null}
              </div>
            )}

            {!loadingConfig && !useRazorpay && (
              <div className="mb-4 flex items-start gap-2 border border-[#eadfc9] bg-[#faf5e9] px-3 py-2.5 text-xs text-[#806c43]">
                <Info size={14} className="mt-0.5 shrink-0" />
                <span>
                  Razorpay online gateway is not configured on the server. Using manual payment recording.
                </span>
              </div>
            )}

            {serverError && (
              <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 space-y-2">
                <p>{serverError}</p>
                {lastOrderId && (
                  <button
                    type="button"
                    onClick={handleReconcileLastOrder}
                    disabled={processingGateway}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172F3B] underline"
                  >
                    <RefreshCw size={12} /> Check payment status
                  </button>
                )}
              </div>
            )}

            <form
              onSubmit={handleSubmit(useRazorpay ? handlePayWithRazorpay : handleReviewManual)}
              className="space-y-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <label className="label">Amount (₹)</label>
                  {outstandingAmount !== undefined && outstandingAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => setValue('amount', outstandingAmount, { shouldValidate: true })}
                      className="text-xs font-semibold text-[#526b4b] hover:underline"
                    >
                      Pay full ₹{Number(outstandingAmount).toLocaleString()}
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder="25000"
                  className="input-field"
                  {...register('amount')}
                />
                {errors.amount && <p className="mt-1.5 text-xs text-red-600">{errors.amount.message}</p>}
              </div>

              {!useRazorpay && (
                <>
                  <div>
                    <AppDropdown<string>
                      label="Payment method"
                      value={selectedPaymentMethod || 'UPI'}
                      options={[
                        { value: 'UPI', label: 'UPI', description: 'Instant UPI / QR payment', icon: Smartphone },
                        { value: 'BANK_TRANSFER', label: 'Bank Transfer (NEFT/IMPS)', description: 'Direct bank account transfer', icon: Building2 },
                        { value: 'CARD', label: 'Credit / Debit Card', description: 'Visa, MasterCard, RuPay', icon: CreditCard },
                        { value: 'CHEQUE', label: 'Cheque', description: 'Bank issued cheque', icon: FileText },
                        { value: 'CASH', label: 'Cash', description: 'Physical cash receipt', icon: Banknote },
                      ]}
                      onChange={(val) => setValue('paymentMethod', val, { shouldValidate: true })}
                    />
                  </div>

                  <div>
                    <label className="label">Reference / Transaction ID (optional)</label>
                    <input type="text" placeholder="TXN123456" className="input-field" {...register('reference')} />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={onClose} disabled={processingGateway} className="btn-secondary">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingConfig || processingGateway}
                  className="h-10 bg-[#172F3B] px-5 text-sm font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60"
                >
                  {processingGateway
                    ? 'Opening Checkout…'
                    : useRazorpay
                    ? `Pay ₹${Number(enteredAmount || outstandingAmount || 0).toLocaleString()} via Razorpay`
                    : 'Review payment'}
                </button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
