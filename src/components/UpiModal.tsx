import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Copy,
  Headphones,
  History,
  IndianRupee,
  Lock,
  QrCode,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { SANDBOX_UID } from '../config/firebase';
import {
  ADMIN_MIN_DEPOSIT,
  buildUpiDeepLink,
  generateUpiQrDataUrl,
  MAX_DEPOSIT,
  MIN_DEPOSIT,
  submitUpiDeposit,
  UpiAppTarget,
} from '../services/upiService';
import { PaymentGatewayConfig, ToastKind, UpiDeposit } from '../types/game';
import {
  FamAppLogo,
  getPaymentMethodInfo,
  GPayLogo,
  PaytmLogo,
  PhonePeLogo,
  UpiLogo,
} from './PaymentMethodIcon';

interface UpiModalProps {
  isOpen: boolean;
  uid: string | null;
  memberId?: string | null;
  displayName?: string;
  email: string;
  deposits: UpiDeposit[];
  gatewayConfig: PaymentGatewayConfig;
  isAdmin: boolean;
  onClose: () => void;
  onOpenSupport?: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

const USER_QUICK_AMOUNTS = [100, 300, 500, 1000, 5000];
const ADMIN_QUICK_AMOUNTS = [1, 2, 10, 100, 500];
const CF_PENDING_KEY = 'arkingwin_cf_pending_order';
const PAYMENT_TIMER_SECONDS = 5 * 60; // 5:00 countdown per payment session

interface PaymentMethodMeta {
  id: UpiAppTarget;
  label: string;
  subtitle: string;
  activeBorder: string;
  activeBg: string;
  ctaClasses: string;
  renderLogo: () => ReactNode;
}

const PAYMENT_METHODS: PaymentMethodMeta[] = [
  {
    id: 'gpay',
    label: 'Google Pay',
    subtitle: 'Instant UPI',
    activeBorder: 'ring-2 ring-[#4285F4]',
    activeBg: 'bg-blue-50/70',
    ctaClasses: 'bg-[#1A73E8] hover:bg-[#1558B0] text-white',
    renderLogo: GPayLogo,
  },
  {
    id: 'phonepe',
    label: 'PhonePe',
    subtitle: 'UPI & Wallet',
    activeBorder: 'ring-2 ring-[#5F259F]',
    activeBg: 'bg-purple-50/70',
    ctaClasses: 'bg-[#5F259F] hover:bg-[#4B1D7F] text-white',
    renderLogo: PhonePeLogo,
  },
  {
    id: 'paytm',
    label: 'Paytm',
    subtitle: 'UPI Express',
    activeBorder: 'ring-2 ring-[#00BAF2]',
    activeBg: 'bg-sky-50/70',
    ctaClasses: 'bg-[#002970] hover:bg-[#001D52] text-white',
    renderLogo: PaytmLogo,
  },
  {
    id: 'fampay',
    label: 'FamApp',
    subtitle: 'FamPay UPI',
    activeBorder: 'ring-2 ring-amber-500',
    activeBg: 'bg-amber-50/80',
    ctaClasses: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
    renderLogo: FamAppLogo,
  },
];

const OTHER_UPI_METHOD: PaymentMethodMeta = {
  id: 'upi',
  label: 'Other UPI App',
  subtitle: 'BHIM · CRED · Bank Apps',
  activeBorder: 'ring-2 ring-emerald-600',
  activeBg: 'bg-emerald-50/70',
  ctaClasses: 'bg-gradient-to-r from-[#0A1628] to-[#0A3431] hover:opacity-95 text-white',
  renderLogo: UpiLogo,
};

// Kept exported for compatibility with existing App.tsx redirect hook
export function savePendingCashfreeOrder(data: {
  orderId: string;
  amount: number;
  env: 'sandbox' | 'production';
} | null): void {
  try {
    if (!data) {
      sessionStorage.removeItem(CF_PENDING_KEY);
    } else {
      sessionStorage.setItem(CF_PENDING_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore
  }
}

export function loadPendingCashfreeOrder(): {
  orderId: string;
  amount: number;
  env: 'sandbox' | 'production';
} | null {
  try {
    const raw = sessionStorage.getItem(CF_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      orderId?: string;
      amount?: number;
      env?: string;
    };
    if (!parsed?.orderId) return null;
    return {
      orderId: parsed.orderId,
      amount: Number(parsed.amount || 0),
      env: parsed.env === 'production' ? 'production' : 'sandbox',
    };
  } catch {
    return null;
  }
}

export function UpiModal({
  isOpen,
  uid,
  memberId = null,
  email,
  deposits,
  gatewayConfig,
  isAdmin,
  onClose,
  onOpenSupport,
  onToast,
}: UpiModalProps) {
  const [modalTab, setModalTab] = useState<'deposit' | 'history'>('deposit');
  const [selectedApp, setSelectedApp] = useState<UpiAppTarget | null>(null);
  const [amountStr, setAmountStr] = useState('500');
  const [utr, setUtr] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sessionSeed, setSessionSeed] = useState(1);
  const [secondsLeft, setSecondsLeft] = useState(PAYMENT_TIMER_SECONDS);

  const minDeposit = isAdmin ? ADMIN_MIN_DEPOSIT : MIN_DEPOSIT;
  const quickAmounts = isAdmin ? ADMIN_QUICK_AMOUNTS : USER_QUICK_AMOUNTS;

  useEffect(() => {
    if (isOpen) {
      setSessionSeed((s) => s + 1);
      setModalTab('deposit');
      setSelectedApp(null);
      setCopied(false);
      setSecondsLeft(PAYMENT_TIMER_SECONDS);
    }
  }, [isOpen]);

  // 5-minute countdown timer while inside the selected payment method section
  useEffect(() => {
    if (!isOpen || modalTab !== 'deposit' || !selectedApp) return;
    if (secondsLeft <= 0) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, modalTab, selectedApp, secondsLeft]);

  const timerExpired = secondsLeft <= 0;
  const timerMinutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const timerSeconds = String(secondsLeft % 60).padStart(2, '0');
  const timerProgressPercent = Math.max(
    0,
    Math.min(100, (secondsLeft / PAYMENT_TIMER_SECONDS) * 100)
  );

  const refId = useMemo(
    () => `AW${String(Date.now()).slice(-5)}${sessionSeed}`,
    [sessionSeed]
  );

  const numericAmount = Math.max(0, Number(amountStr) || 0);
  const validAmount =
    numericAmount >= minDeposit && numericAmount <= MAX_DEPOSIT;
  const effectiveAmount = validAmount ? numericAmount : minDeposit;

  const activeUpiId = gatewayConfig.upiId;
  const activeMerchantName = gatewayConfig.merchantName;
  const customQr = gatewayConfig.customQrDataUrl;

  const selectedMeta: PaymentMethodMeta | null = useMemo(() => {
    if (!selectedApp) return null;
    if (selectedApp === 'upi') return OTHER_UPI_METHOD;
    return PAYMENT_METHODS.find((m) => m.id === selectedApp) || OTHER_UPI_METHOD;
  }, [selectedApp]);

  const upiLink = useMemo(
    () =>
      buildUpiDeepLink(
        effectiveAmount,
        refId,
        activeUpiId,
        activeMerchantName
      ),
    [effectiveAmount, refId, activeUpiId, activeMerchantName]
  );

  useEffect(() => {
    if (!isOpen || !selectedApp) return;
    if (customQr) {
      setQrDataUrl(customQr);
      return;
    }
    let active = true;
    generateUpiQrDataUrl(upiLink)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, selectedApp, upiLink, customQr]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(activeUpiId);
      setCopied(true);
      onToast('success', 'UPI ID copied', activeUpiId);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('error', 'Copy failed', 'Please copy the UPI ID manually.');
    }
  };

  const handleFillTestUtr = () => {
    const random12 = String(
      Math.floor(100000000000 + Math.random() * 899999999999)
    );
    setUtr(random12);
  };

  const handleSelectMethod = (app: UpiAppTarget) => {
    if (!validAmount) {
      onToast(
        'warning',
        'Invalid deposit amount',
        `Enter an amount between ₹${minDeposit} and ₹${MAX_DEPOSIT.toLocaleString(
          'en-IN'
        )} first.`
      );
      return;
    }
    setSessionSeed((s) => s + 1);
    setSelectedApp(app);
    setSecondsLeft(PAYMENT_TIMER_SECONDS);
    setCopied(false);
  };

  const handleRestartTimer = () => {
    setSessionSeed((s) => s + 1);
    setSecondsLeft(PAYMENT_TIMER_SECONDS);
    setCopied(false);
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (timerExpired) {
      onToast(
        'warning',
        'Payment session expired',
        'Please restart the 5:00 timer before submitting your UTR.'
      );
      return;
    }
    if (!validAmount) {
      onToast(
        'warning',
        'Invalid deposit amount',
        `Enter an amount between ₹${minDeposit} and ₹${MAX_DEPOSIT.toLocaleString(
          'en-IN'
        )}.`
      );
      return;
    }
    if (utr.length !== 12) {
      onToast(
        'warning',
        '12-digit UTR required',
        'Enter the exact 12-digit UTR number from your payment receipt.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await submitUpiDeposit({
        uid,
        email,
        amount: numericAmount,
        utr,
        upiId: activeUpiId,
        paymentMethod: selectedMeta?.id || 'upi',
        isAdmin,
      });
      onToast(
        'success',
        'Deposit submitted',
        `₹${numericAmount.toFixed(2)} (UTR ${utr}) sent for approval.`
      );
      setUtr('');
      setModalTab('history');
    } catch (err) {
      onToast(
        'error',
        'Deposit submission failed',
        err instanceof Error ? err.message : 'Check amount and 12-digit UTR.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0A1628]/65 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="relative z-10 w-full sm:max-w-lg bg-[#EEF2F6] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
          >
            {/* Refined Dark Obsidian-Emerald Header */}
            <div className="bg-gradient-to-br from-[#0A1628] via-[#0F2537] to-[#0A3431] text-white px-5 pt-4 pb-4 shrink-0">
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
                    <IndianRupee className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold tracking-tight truncate">
                      Recharge Wallet
                    </h3>
                    <p className="text-xs text-emerald-200/90 mt-0.5 truncate">
                      Min ₹{minDeposit} · Max ₹
                      {MAX_DEPOSIT.toLocaleString('en-IN')}
                      {isAdmin ? ' · Admin' : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close recharge modal"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Sub-tabs inside header for sleek fintech feel */}
              <div className="mt-4 grid grid-cols-2 gap-1 bg-white/10 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setModalTab('deposit')}
                  className={`min-h-[38px] rounded-lg text-xs font-extrabold transition-all ${
                    modalTab === 'deposit'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Deposit Funds
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('history')}
                  className={`min-h-[38px] rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                    modalTab === 'history'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>History ({deposits.length})</span>
                </button>
              </div>
            </div>

            {modalTab === 'deposit' ? (
              <AnimatePresence mode="wait">
                {!selectedMeta ? (
                  <motion.div
                    key="picker"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.18 }}
                    className="p-4 sm:p-5 overflow-y-auto space-y-4 pb-safe"
                  >
                    {/* Step 1: Amount Card */}
                    <section className="bg-white rounded-2xl p-4 shadow-[0_4px_14px_-6px_rgba(15,23,42,0.1)] ring-1 ring-slate-200/80 space-y-3">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="upi-amount-input"
                          className="text-xs font-extrabold text-slate-900"
                        >
                          1. Enter Deposit Amount
                        </label>
                        <span className="text-[11px] font-mono font-semibold text-slate-500">
                          ₹{minDeposit} – ₹{MAX_DEPOSIT.toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="grid grid-cols-5 gap-1.5">
                        {quickAmounts.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setAmountStr(String(amt))}
                            className={`min-h-[40px] rounded-xl text-xs font-extrabold font-mono tabular-nums transition-all ${
                              numericAmount === amt
                                ? 'bg-[#0F2537] text-white shadow-xs'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            ₹{amt}
                          </button>
                        ))}
                      </div>

                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-extrabold text-slate-400">
                          ₹
                        </span>
                        <input
                          id="upi-amount-input"
                          type="number"
                          min={minDeposit}
                          max={MAX_DEPOSIT}
                          step="1"
                          value={amountStr}
                          onChange={(e) => setAmountStr(e.target.value)}
                          placeholder={`Amount (${minDeposit} - ${MAX_DEPOSIT})`}
                          className="w-full min-h-[48px] pl-8 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-lg font-mono tabular-nums font-extrabold text-slate-900"
                        />
                      </div>
                    </section>

                    {/* Step 2: Payment Method Picker — opens dedicated payment section on tap */}
                    <section className="bg-white rounded-2xl p-4 shadow-[0_4px_14px_-6px_rgba(15,23,42,0.1)] ring-1 ring-slate-200/80 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-extrabold text-slate-900">
                          2. Select Payment Method
                        </p>
                        <span className="text-[11px] text-emerald-700 font-semibold">
                          Tap to pay
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {PAYMENT_METHODS.map((method) => (
                          <button
                            key={method.id}
                            type="button"
                            onClick={() => handleSelectMethod(method.id)}
                            className="min-h-[62px] p-2.5 rounded-2xl text-left transition-all flex items-center gap-2.5 active:scale-[0.98] bg-slate-50 hover:bg-emerald-50/60 hover:ring-emerald-300 ring-1 ring-slate-200/80"
                          >
                            {method.renderLogo()}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-extrabold text-slate-900 truncate">
                                {method.label}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate mt-0.5">
                                {method.subtitle}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectMethod('upi')}
                        className="w-full min-h-[56px] px-3 py-2 rounded-2xl flex items-center justify-between gap-3 transition-all active:scale-[0.99] bg-slate-50 hover:bg-emerald-50/60 hover:ring-emerald-300 ring-1 ring-slate-200/80"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {OTHER_UPI_METHOD.renderLogo()}
                          <span className="text-left min-w-0">
                            <span className="block text-xs font-extrabold text-slate-900">
                              {OTHER_UPI_METHOD.label}
                            </span>
                            <span className="block text-[10px] text-slate-500 truncate">
                              {OTHER_UPI_METHOD.subtitle}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    </section>

                    {/* Support & Security Footer */}
                    <div className="space-y-2 pt-0.5">
                      {onOpenSupport && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenSupport();
                          }}
                          className="w-full min-h-[42px] rounded-xl bg-white hover:bg-slate-50 ring-1 ring-slate-200/80 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Headphones className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Need Help? Customer Support</span>
                        </button>
                      )}
                      <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                        <Lock className="w-3 h-3" />
                        <span>Verified via 12-digit UTR reference</span>
                      </p>
                    </div>
                  </motion.div>
                ) : (
                  <motion.form
                    key={`pay_${selectedMeta.id}`}
                    onSubmit={handleSubmitUtr}
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 16 }}
                    transition={{ duration: 0.2 }}
                    className="p-4 sm:p-5 overflow-y-auto space-y-3.5 pb-safe"
                  >
                    {/* Back Bar + Live 5:00 Countdown */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedApp(null)}
                        className="min-h-[38px] px-3 rounded-xl bg-white hover:bg-slate-50 ring-1 ring-slate-200/80 text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5 transition-colors shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Change Method</span>
                      </button>

                      <div
                        className={`min-h-[38px] px-3 rounded-xl ring-1 inline-flex items-center gap-1.5 font-mono tabular-nums text-xs font-extrabold shrink-0 ${
                          timerExpired
                            ? 'bg-rose-50 text-rose-700 ring-rose-200'
                            : secondsLeft <= 60
                              ? 'bg-amber-50 text-amber-800 ring-amber-200'
                              : 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                        }`}
                      >
                        <Clock3 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {timerExpired
                            ? '00:00 Expired'
                            : `${timerMinutes}:${timerSeconds}`}
                        </span>
                      </div>
                    </div>

                    {/* Main Inner Payment Section: QR Code + UPI ID + UTR (No Open App button) */}
                    <section className="bg-white rounded-2xl p-4 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.14)] ring-1 ring-emerald-200/90 space-y-4">
                      {/* Timer Progress Line */}
                      <div className="space-y-3 pb-3 border-b border-slate-100">
                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-1000 linear ${
                              timerExpired
                                ? 'bg-rose-500'
                                : secondsLeft <= 60
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                            }`}
                            style={{ width: `${timerProgressPercent}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {selectedMeta.renderLogo()}
                            <div className="min-w-0">
                              <p className="text-sm font-extrabold text-slate-900 truncate">
                                Pay ₹{effectiveAmount} · {selectedMeta.label}
                              </p>
                              <p className="text-[11px] text-emerald-700 font-semibold truncate">
                                {activeMerchantName}
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 shrink-0">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Verified</span>
                          </span>
                        </div>
                      </div>

                      {/* Framed QR Scanner Box (Blurred if 5:00 timer expired) */}
                      <div className="flex flex-col items-center">
                        <div className="relative p-3 bg-white rounded-2xl ring-1 ring-slate-200 shadow-xs">
                          <span aria-hidden="true" className="absolute top-1.5 left-1.5 w-4 h-4 border-t-2 border-l-2 border-emerald-600 rounded-tl-md" />
                          <span aria-hidden="true" className="absolute top-1.5 right-1.5 w-4 h-4 border-t-2 border-r-2 border-emerald-600 rounded-tr-md" />
                          <span aria-hidden="true" className="absolute bottom-1.5 left-1.5 w-4 h-4 border-b-2 border-l-2 border-emerald-600 rounded-bl-md" />
                          <span aria-hidden="true" className="absolute bottom-1.5 right-1.5 w-4 h-4 border-b-2 border-r-2 border-emerald-600 rounded-br-md" />

                          <div className="w-48 h-48 flex items-center justify-center overflow-hidden rounded-lg relative">
                            {qrDataUrl ? (
                              <img
                                src={qrDataUrl}
                                alt={`UPI QR scanner code for ${activeMerchantName}`}
                                className={`w-full h-full object-contain transition-all ${
                                  timerExpired ? 'blur-md opacity-40' : ''
                                }`}
                              />
                            ) : (
                              <QrCode className="w-12 h-12 text-slate-300" />
                            )}

                            {timerExpired && (
                              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/75 rounded-lg p-3 text-center">
                                <p className="text-xs font-extrabold text-rose-700">
                                  Timer Expired
                                </p>
                                <button
                                  type="button"
                                  onClick={handleRestartTimer}
                                  className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-[#0A1628] to-[#0A3431] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Restart 5:00</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <p className="mt-2.5 text-[11px] font-semibold text-slate-500 text-center">
                          {timerExpired
                            ? 'Restart the timer to scan and complete your payment'
                            : `Scan QR or copy UPI ID below in ${selectedMeta.label} within ${timerMinutes}:${timerSeconds}`}
                        </p>
                      </div>

                      {/* Copyable Merchant UPI ID */}
                      <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Merchant UPI ID
                          </p>
                          <p className="text-xs font-mono font-extrabold text-slate-900 truncate">
                            {activeUpiId}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="min-h-[36px] px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-extrabold text-slate-800 flex items-center gap-1.5 shrink-0 transition-colors"
                        >
                          {copied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copied ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      {/* 12-Digit UTR Input */}
                      <div className="pt-2 border-t border-slate-100 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="utr-input"
                            className="block text-xs font-extrabold text-slate-800"
                          >
                            Enter 12-Digit UTR Number
                          </label>
                          <div className="flex items-center gap-2">
                            {(!uid || uid === SANDBOX_UID) && !memberId && (
                              <button
                                type="button"
                                onClick={handleFillTestUtr}
                                className="text-[11px] font-bold text-emerald-700 hover:underline"
                              >
                                Test UTR
                              </button>
                            )}
                            <span
                              className={`text-[11px] font-mono tabular-nums font-extrabold ${
                                utr.length === 12
                                  ? 'text-emerald-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {utr.length}/12
                            </span>
                          </div>
                        </div>
                        <input
                          id="utr-input"
                          type="text"
                          inputMode="numeric"
                          maxLength={12}
                          value={utr}
                          onChange={(e) =>
                            setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))
                          }
                          placeholder="Enter 12-digit UTR (e.g. 432198765432)"
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-mono tabular-nums tracking-widest font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />

                        <button
                          type="submit"
                          disabled={submitting || !validAmount || timerExpired}
                          className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-[#0A1628] to-[#0A3431] hover:opacity-95 disabled:opacity-45 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99]"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          <span>
                            {submitting
                              ? 'Submitting Deposit...'
                              : timerExpired
                                ? 'Session Expired · Restart Timer'
                                : `Submit ₹${validAmount ? numericAmount : 0} Deposit`}
                          </span>
                        </button>
                      </div>
                    </section>

                    {/* Support & Security Footer */}
                    <div className="space-y-2 pt-0.5">
                      {onOpenSupport && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenSupport();
                          }}
                          className="w-full min-h-[42px] rounded-xl bg-white hover:bg-slate-50 ring-1 ring-slate-200/80 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Headphones className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Need Help? Customer Support</span>
                        </button>
                      )}
                      <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                        <Lock className="w-3 h-3" />
                        <span>Complete payment before timer reaches 00:00</span>
                      </p>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            ) : (
              <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5">
                {deposits.length === 0 ? (
                  <div className="bg-white rounded-2xl py-12 px-4 text-center space-y-2 ring-1 ring-slate-200/80">
                    <QrCode className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">
                      No deposit requests yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Choose a payment app in Deposit Funds to get started.
                    </p>
                  </div>
                ) : (
                  deposits.map((dep) => {
                    const isApproved = dep.status === 'approved';
                    const isRejected = dep.status === 'rejected';
                    const methodInfo = getPaymentMethodInfo(dep.paymentMethod);
                    return (
                      <div
                        key={dep.depositId}
                        className="bg-white rounded-2xl ring-1 ring-slate-200/80 p-3.5 flex items-center justify-between gap-3 shadow-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {methodInfo.renderIcon('md')}
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold font-mono tabular-nums text-slate-900">
                              ₹{dep.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 truncate mt-0.5">
                              {methodInfo.label} · UTR {dep.utr}
                            </p>
                            {dep.adminNote && (
                              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                {dep.adminNote}
                              </p>
                            )}
                          </div>
                        </div>
                        <div
                          className={`inline-flex items-center gap-1 text-xs font-extrabold capitalize shrink-0 ${
                            isApproved
                              ? 'text-emerald-700'
                              : isRejected
                                ? 'text-rose-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {isApproved ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : isRejected ? (
                            <XCircle className="w-4 h-4" />
                          ) : (
                            <Clock3 className="w-4 h-4" />
                          )}
                          <span>{dep.status}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
