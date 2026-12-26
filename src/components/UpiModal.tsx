import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Clock3,
  CreditCard,
  ExternalLink,
  History,
  IndianRupee,
  Lock,
  Phone,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { SANDBOX_UID } from '../config/firebase';
import {
  approveDepositAtomic,
  createCashfreeOrder,
  creditSandboxCashfreeDeposit,
  fetchCashfreeStatus,
  MAX_DEPOSIT,
  MIN_DEPOSIT,
  submitUpiDeposit,
  verifyCashfreeOrder,
} from '../services/upiService';
import { PaymentGatewayConfig, ToastKind, UpiDeposit } from '../types/game';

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
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

const QUICK_AMOUNTS = [100, 300, 500, 1000, 5000];
const CF_PHONE_KEY = 'arkingwin_cf_phone';
const CF_PENDING_KEY = 'arkingwin_cf_pending_order';

declare global {
  interface Window {
    Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: {
        paymentSessionId: string;
        redirectTarget?: '_modal' | '_self' | '_blank';
      }) => Promise<{
        error?: { message?: string };
        redirect?: boolean;
        paymentDetails?: unknown;
      }>;
    };
  }
}

async function loadCashfreeSdk(): Promise<void> {
  if (typeof window !== 'undefined' && window.Cashfree) return;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-cashfree-sdk="v3"]'
    );
    if (existing) {
      if (window.Cashfree) {
        resolve();
        return;
      }
      if (existing.dataset.loaded === 'error') {
        existing.remove();
      } else {
        const timeout = setTimeout(() => {
          reject(new Error('Cashfree SDK load timed out. Please retry.'));
        }, 12000);
        existing.addEventListener(
          'load',
          () => {
            clearTimeout(timeout);
            if (window.Cashfree) resolve();
            else reject(new Error('Cashfree SDK initialized without Cashfree object.'));
          },
          { once: true }
        );
        existing.addEventListener(
          'error',
          () => {
            clearTimeout(timeout);
            reject(new Error('Failed to load Cashfree SDK.'));
          },
          { once: true }
        );
        return;
      }
    }

    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.dataset.cashfreeSdk = 'v3';
    const timeout = setTimeout(() => {
      script.dataset.loaded = 'error';
      reject(new Error('Cashfree SDK timed out. Check internet connection.'));
    }, 12000);
    script.onload = () => {
      clearTimeout(timeout);
      script.dataset.loaded = 'true';
      if (window.Cashfree) resolve();
      else reject(new Error('Cashfree SDK unavailable.'));
    };
    script.onerror = () => {
      clearTimeout(timeout);
      script.dataset.loaded = 'error';
      reject(new Error('Failed to load Cashfree SDK.'));
    };
    document.head.appendChild(script);
  });
}

function getSavedPhone(): string {
  try {
    return localStorage.getItem(CF_PHONE_KEY) || '';
  } catch {
    return '';
  }
}

function savePhone(phone: string): void {
  try {
    localStorage.setItem(CF_PHONE_KEY, phone);
  } catch {
    // ignore
  }
}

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
  displayName = 'ArkingWin Player',
  email,
  deposits,
  gatewayConfig,
  isAdmin,
  onClose,
  onToast,
}: UpiModalProps) {
  const [modalTab, setModalTab] = useState<'deposit' | 'history'>('deposit');
  const [amountStr, setAmountStr] = useState('500');
  const [phoneInput, setPhoneInput] = useState<string>(() => getSavedPhone());
  const [cfBusy, setCfBusy] = useState(false);
  const [cfError, setCfError] = useState<string | null>(null);
  const [cfStatus, setCfStatus] = useState<{
    checked: boolean;
    configured: boolean;
    detectedEnv?: 'sandbox' | 'production';
    serverAvailable: boolean;
  }>({ checked: false, configured: false, serverAvailable: true });
  const [pendingCfOrder, setPendingCfOrder] = useState<{
    orderId: string;
    amount: number;
    env: 'sandbox' | 'production';
  } | null>(() => loadPendingCashfreeOrder());

  const effectiveCustomerId = uid || memberId || SANDBOX_UID;
  const effectiveCfEnv = cfStatus.detectedEnv || gatewayConfig.cashfreeEnv;

  useEffect(() => {
    if (isOpen) {
      setModalTab('deposit');
      setCfError(null);
      setPendingCfOrder(loadPendingCashfreeOrder());
      fetchCashfreeStatus().then((st) => {
        setCfStatus({
          checked: true,
          configured: st.configured,
          detectedEnv: st.detectedEnv,
          serverAvailable: st.serverAvailable,
        });
      });
    }
  }, [isOpen]);

  const numericAmount = Math.max(0, Number(amountStr) || 0);
  const validAmount =
    numericAmount >= MIN_DEPOSIT && numericAmount <= MAX_DEPOSIT;

  const applyVerifiedCashfreeCredit = async (verify: {
    verified: boolean;
    newlyCredited: boolean;
    alreadyCredited: boolean;
    orderId: string;
    orderStatus: string;
    orderAmount: number;
    cfOrderId: string;
    bankReference: string;
  }) => {
    if (!verify.verified) {
      onToast(
        'warning',
        `Payment Status: ${verify.orderStatus}`,
        'Order is not marked PAID yet. Complete payment and tap Verify Status.'
      );
      return false;
    }

    savePendingCashfreeOrder(null);
    setPendingCfOrder(null);

    if (verify.alreadyCredited && !verify.newlyCredited) {
      onToast(
        'info',
        'Already Credited',
        `Order ${verify.orderId} is already in your wallet.`
      );
      setModalTab('history');
      return true;
    }

    const creditAmount = verify.orderAmount || numericAmount;

    if (!uid || uid === SANDBOX_UID) {
      await creditSandboxCashfreeDeposit({
        amount: creditAmount,
        orderId: verify.orderId,
        userId: memberId || SANDBOX_UID,
        userEmail: email || `${memberId || 'player'}@arkingwin.app`,
        bankReference: verify.bankReference || verify.cfOrderId,
      });
      onToast(
        'success',
        `₹${creditAmount.toFixed(2)} Added via Cashfree`,
        `Order ${verify.orderId}`
      );
      setModalTab('history');
      return true;
    }

    const digits = (verify.bankReference || verify.cfOrderId || '').replace(
      /\D/g,
      ''
    );
    const numericRef = (digits + String(Date.now())).slice(-12).padStart(12, '0');
    const created = await submitUpiDeposit({
      uid,
      email,
      amount: creditAmount,
      utr: numericRef,
      upiId: 'cashfree@pg',
    });
    if (isAdmin) {
      await approveDepositAtomic(created, true);
      onToast(
        'success',
        `₹${creditAmount.toFixed(2)} Credited`,
        `Cashfree Order ${verify.orderId}`
      );
    } else {
      onToast(
        'success',
        'Cashfree Payment Verified',
        `Order ${verify.orderId} (Ref ${numericRef}) submitted for wallet credit.`
      );
    }
    setModalTab('history');
    return true;
  };

  const handleVerifyPendingOrder = async (orderToVerify?: {
    orderId: string;
    amount: number;
    env: 'sandbox' | 'production';
  }) => {
    const target = orderToVerify || pendingCfOrder;
    if (!target || cfBusy) return;
    setCfBusy(true);
    try {
      const verify = await verifyCashfreeOrder({
        orderId: target.orderId,
        env: target.env,
      });
      await applyVerifiedCashfreeCredit(verify);
    } catch (err) {
      onToast(
        'error',
        'Verification check failed',
        err instanceof Error ? err.message : 'Unable to verify order.'
      );
    } finally {
      setCfBusy(false);
    }
  };

  const handleCashfreePay = async (
    redirectTarget: '_modal' | '_self' = '_modal'
  ) => {
    if (cfBusy) return;
    if (!validAmount) {
      onToast(
        'warning',
        'Invalid deposit amount',
        `Enter an amount between ₹${MIN_DEPOSIT} and ₹${MAX_DEPOSIT.toLocaleString(
          'en-IN'
        )}.`
      );
      return;
    }

    const cleanPhone = phoneInput.replace(/\D/g, '');
    if (cleanPhone && !/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      onToast(
        'warning',
        'Invalid mobile number',
        'Enter a valid 10-digit Indian mobile number or leave it blank.'
      );
      return;
    }
    if (cleanPhone) {
      savePhone(cleanPhone);
    }

    setCfBusy(true);
    setCfError(null);
    try {
      const order = await createCashfreeOrder({
        amount: numericAmount,
        customerId: effectiveCustomerId,
        customerName: displayName,
        customerEmail: email || `${effectiveCustomerId}@arkingwin.app`,
        customerPhone: cleanPhone || undefined,
        env: effectiveCfEnv,
      });

      if (!order.configured || !order.paymentSessionId) {
        setCfStatus((prev) => ({ ...prev, checked: true, configured: false }));
        onToast(
          'info',
          'Cashfree keys not configured yet',
          order.message ||
            'Add CASHFREE_APP_ID and CASHFREE_SECRET_KEY in AI Studio Secrets.'
        );
        return;
      }

      const activeEnv = order.env || effectiveCfEnv;
      const pendingObj = {
        orderId: order.orderId,
        amount: numericAmount,
        env: activeEnv,
      };
      savePendingCashfreeOrder(pendingObj);
      setPendingCfOrder(pendingObj);

      await loadCashfreeSdk();
      if (!window.Cashfree) {
        throw new Error('Cashfree SDK unavailable.');
      }

      const cf = window.Cashfree({ mode: activeEnv });
      const result = await cf.checkout({
        paymentSessionId: order.paymentSessionId,
        redirectTarget,
      });

      if (redirectTarget === '_self') {
        return;
      }

      const verify = await verifyCashfreeOrder({
        orderId: order.orderId,
        env: activeEnv,
      });

      if (verify.verified) {
        await applyVerifiedCashfreeCredit(verify);
      } else if (result?.error?.message) {
        onToast(
          'error',
          'Cashfree payment incomplete',
          `${result.error.message}. If money was deducted, tap Verify Status.`
        );
      } else {
        onToast(
          'info',
          `Order Status: ${verify.orderStatus}`,
          'Tap "Verify Status" once you finish paying.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout failed.';
      setCfError(msg);
      onToast('error', 'Cashfree checkout error', msg);
    } finally {
      setCfBusy(false);
    }
  };

  const handleSandboxCashfreeTest = async () => {
    if (cfBusy || !validAmount || effectiveCfEnv !== 'sandbox') return;
    setCfBusy(true);
    try {
      const orderId = `cf_demo_${Date.now().toString().slice(-6)}`;
      await creditSandboxCashfreeDeposit({
        amount: numericAmount,
        orderId,
        userId: memberId || SANDBOX_UID,
        userEmail: email || `${memberId || 'player'}@arkingwin.app`,
        isDemo: true,
      });
      onToast(
        'success',
        `₹${numericAmount.toFixed(2)} Credited (Sandbox Test)`,
        `Simulated Cashfree Order ${orderId}`
      );
      setModalTab('history');
    } finally {
      setCfBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-xs">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900">
                      Recharge Wallet
                    </h3>
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200">
                      Cashfree
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Min ₹{MIN_DEPOSIT} · Max ₹
                    {MAX_DEPOSIT.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close recharge modal"
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Sub-tabs */}
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1.5 gap-1.5">
              <button
                type="button"
                onClick={() => setModalTab('deposit')}
                className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  modalTab === 'deposit'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Deposit Funds
              </button>
              <button
                type="button"
                onClick={() => setModalTab('history')}
                className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 ${
                  modalTab === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Deposit History ({deposits.length})</span>
              </button>
            </div>

            {modalTab === 'deposit' ? (
              <div className="p-5 overflow-y-auto space-y-4 pb-safe">
                {/* Cashfree Gateway Hero Card */}
                <div className="rounded-2xl bg-gradient-to-br from-violet-950 via-slate-900 to-slate-950 text-white p-4 shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-violet-500/20 border border-violet-400/30 flex items-center justify-center text-violet-300">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                          Official Payment Partner
                        </p>
                        <h4 className="text-sm font-extrabold">
                          Cashfree Secure Checkout
                        </h4>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-white">
                      {effectiveCfEnv}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    UPI Intent (GPay, PhonePe, Paytm) · Debit/Credit Cards · NetBanking
                  </p>

                  {cfStatus.checked && (
                    <div className="pt-1 flex items-center gap-1.5 text-[11px] font-semibold">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          !cfStatus.serverAvailable
                            ? 'bg-rose-400'
                            : cfStatus.configured
                              ? 'bg-emerald-400'
                              : 'bg-amber-400'
                        }`}
                      />
                      <span className="text-slate-200">
                        {!cfStatus.serverAvailable
                          ? 'Backend API unavailable on static host'
                          : cfStatus.configured
                            ? `Gateway Connected (${effectiveCfEnv.toUpperCase()})`
                            : 'Waiting for Cashfree API keys in Secrets'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Step 1: Amount Selector */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="cf-amount-input"
                      className="text-xs font-bold text-slate-700"
                    >
                      1. Select or Enter Amount (INR)
                    </label>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">
                      ₹{MIN_DEPOSIT} – ₹{MAX_DEPOSIT.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    {QUICK_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmountStr(String(amt))}
                        className={`min-h-[42px] rounded-xl text-xs font-bold font-mono tabular-nums border transition-all ${
                          numericAmount === amt
                            ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono font-bold text-slate-500">
                      ₹
                    </span>
                    <input
                      id="cf-amount-input"
                      type="number"
                      min={MIN_DEPOSIT}
                      max={MAX_DEPOSIT}
                      step="1"
                      value={amountStr}
                      onChange={(e) => setAmountStr(e.target.value)}
                      placeholder="Enter amount (100 - 50000)"
                      className="w-full min-h-[46px] pl-8 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-base font-mono tabular-nums font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:bg-white"
                    />
                  </div>
                </div>

                {/* Step 2: Mobile Number */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="cf-phone-input"
                    className="block text-xs font-bold text-slate-700"
                  >
                    2. Mobile Number (For UPI App &amp; OTP)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="cf-phone-input"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phoneInput}
                      onChange={(e) =>
                        setPhoneInput(
                          e.target.value.replace(/\D/g, '').slice(0, 10)
                        )
                      }
                      placeholder="10-digit mobile number (e.g. 98XXXXXXXX)"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600 text-sm font-mono font-semibold text-slate-900"
                    />
                  </div>
                </div>

                {/* Pending Order Status Checker */}
                {pendingCfOrder && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-emerald-950 truncate">
                        Pending Order: {pendingCfOrder.orderId}
                      </p>
                      <p className="text-[11px] text-emerald-800">
                        ₹{pendingCfOrder.amount} · Paid already? Tap verify.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={cfBusy}
                      onClick={() => handleVerifyPendingOrder()}
                      className="min-h-[36px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${cfBusy ? 'animate-spin' : ''}`}
                      />
                      <span>Verify Status</span>
                    </button>
                  </div>
                )}

                {/* Missing Secrets Notice + Sandbox Demo Fallback */}
                {cfStatus.checked && !cfStatus.configured && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-950">
                    <p className="font-bold">Cashfree Server Credentials Not Set</p>
                    <p className="leading-relaxed">
                      Add{' '}
                      <span className="font-mono font-bold">CASHFREE_APP_ID</span>{' '}
                      and{' '}
                      <span className="font-mono font-bold">
                        CASHFREE_SECRET_KEY
                      </span>{' '}
                      in AI Studio <strong>Secrets</strong> to open live Cashfree
                      checkout.
                    </p>
                    {effectiveCfEnv === 'sandbox' &&
                      (!uid || uid === SANDBOX_UID) && (
                        <button
                          type="button"
                          disabled={cfBusy || !validAmount}
                          onClick={handleSandboxCashfreeTest}
                          className="min-h-[40px] w-full px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                        >
                          Simulate Cashfree Credit (Sandbox Test ₹
                          {validAmount ? numericAmount : 0})
                        </button>
                      )}
                  </div>
                )}

                {cfError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1">
                    <p className="font-bold">Cashfree Gateway Notice</p>
                    <p className="leading-relaxed">{cfError}</p>
                    {cfError.toLowerCase().includes('not enabled') && (
                      <p className="text-[11px] text-rose-700 pt-0.5">
                        Enable live transactions in your Cashfree Merchant
                        Dashboard (or add Sandbox keys and switch to Sandbox in
                        Admin &rarr; Gateway).
                      </p>
                    )}
                  </div>
                )}

                {/* Pay Buttons */}
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={cfBusy || !validAmount}
                    onClick={() => handleCashfreePay('_modal')}
                    className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-45 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99]"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {cfBusy
                        ? 'Opening Cashfree Checkout...'
                        : `Pay ₹${validAmount ? numericAmount : 0} via Cashfree`}
                    </span>
                  </button>

                  {cfStatus.configured && (
                    <button
                      type="button"
                      disabled={cfBusy || !validAmount}
                      onClick={() => handleCashfreePay('_self')}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Full-Page Cashfree Checkout</span>
                    </button>
                  )}

                  <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5 pt-0.5">
                    <Lock className="w-3 h-3" />
                    <span>256-bit SSL Encrypted · Instant Wallet Verification</span>
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-5 overflow-y-auto space-y-3">
                {deposits.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      No deposit requests yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Switch to Deposit Funds to pay securely via Cashfree.
                    </p>
                  </div>
                ) : (
                  deposits.map((dep) => {
                    const isApproved = dep.status === 'approved';
                    const isRejected = dep.status === 'rejected';
                    return (
                      <div
                        key={dep.depositId}
                        className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                            ₹{dep.amount.toFixed(2)}
                          </p>
                          <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                            Ref: {dep.utr}
                          </p>
                          {dep.adminNote && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {dep.adminNote}
                            </p>
                          )}
                        </div>
                        <div
                          className={`inline-flex items-center gap-1 text-xs font-bold capitalize ${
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
