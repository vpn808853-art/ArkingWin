import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  CreditCard,
  KeyRound,
  Lock,
  PlusCircle,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ADMIN_EMAIL, SANDBOX_UID } from '../config/firebase';
import { signInWithGoogle } from '../services/authService';
import {
  getAdminRoundOverride,
  getPrimaryColorForNumber,
  pickRandomNumberForColor,
  setAdminRoundOverride,
  updateGameSettings,
} from '../services/gameEngine';
import {
  approveDepositAtomic,
  fetchCashfreeStatus,
  markWithdrawalPaidAtomic,
  rejectDepositAtomic,
  rejectWithdrawalAtomic,
  savePaymentGatewayConfig,
  subscribeAllAdminDeposits,
  subscribeAllAdminWithdrawals,
  testCashfreeConnection,
} from '../services/upiService';
import {
  AdminTrafficUser,
  creditSandboxTestFunds,
  subscribeAdminTrafficUsers,
  subscribePeriodBetsForAdmin,
  toMillis,
} from '../services/walletService';
import {
  BetOrder,
  CashfreeEnv,
  ColorChoice,
  GameMode,
  GameSettings,
  PaymentGatewayConfig,
  RngMode,
  ToastKind,
  UpiDeposit,
  UpiWithdrawal,
} from '../types/game';

interface AdminPanelProps {
  isOpen: boolean;
  uid: string | null;
  isFirebaseAdmin: boolean;
  activeMode: GameMode;
  currentDisplayPeriod: string;
  gameSettings: GameSettings;
  gatewayConfig: PaymentGatewayConfig;
  onClose: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

type AdminTab = 'round' | 'traffic' | 'payments' | 'gateway' | 'settings';

const ADMIN_PIN = '1234';

function getDigitAccentClasses(num: number, selected: boolean): string {
  if (selected) {
    if (num === 0) {
      return 'bg-[linear-gradient(135deg,#e11d48_50%,#7c3aed_50%)] text-white border-transparent ring-2 ring-slate-900 shadow-sm';
    }
    if (num === 5) {
      return 'bg-[linear-gradient(135deg,#059669_50%,#7c3aed_50%)] text-white border-transparent ring-2 ring-slate-900 shadow-sm';
    }
    if (num % 2 === 1) {
      return 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-500/30 shadow-sm';
    }
    return 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500/30 shadow-sm';
  }
  if (num === 0 || num === 5) {
    return 'bg-violet-50/70 text-violet-900 border-violet-200 hover:bg-violet-100/70';
  }
  if (num % 2 === 1) {
    return 'bg-emerald-50/70 text-emerald-900 border-emerald-200 hover:bg-emerald-100/70';
  }
  return 'bg-rose-50/70 text-rose-900 border-rose-200 hover:bg-rose-100/70';
}

export function AdminPanel({
  isOpen,
  uid,
  isFirebaseAdmin,
  activeMode,
  currentDisplayPeriod,
  gameSettings,
  gatewayConfig,
  onClose,
  onToast,
}: AdminPanelProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('round');
  const [pin, setPin] = useState('');
  const overrideMode: GameMode = activeMode;
  const [activeOverrideNum, setActiveOverrideNum] = useState<number | null>(null);
  const [periodBets, setPeriodBets] = useState<BetOrder[]>([]);
  const [deposits, setDeposits] = useState<UpiDeposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<UpiWithdrawal[]>([]);
  const [trafficUsers, setTrafficUsers] = useState<AdminTrafficUser[]>([]);
  const [trafficSearch, setTrafficSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Cashfree Payment Gateway State
  const [gwCashfreeEnv, setGwCashfreeEnv] = useState<CashfreeEnv>(gatewayConfig.cashfreeEnv);
  const [gwSaving, setGwSaving] = useState(false);
  const [cashfreeServerStatus, setCashfreeServerStatus] = useState<{
    configured: boolean;
    appIdPreview: string | null;
    detectedEnv?: CashfreeEnv;
    serverAvailable?: boolean;
  }>({ configured: false, appIdPreview: null, serverAvailable: true });
  const [cfTesting, setCfTesting] = useState(false);
  const [cfTestResult, setCfTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    setGwCashfreeEnv(gatewayConfig.cashfreeEnv);
  }, [gatewayConfig]);

  useEffect(() => {
    if (!isOpen || !unlocked || activeTab !== 'gateway') return;
    fetchCashfreeStatus().then((st) => {
      setCashfreeServerStatus(st);
      if (st.configured && st.detectedEnv) {
        setGwCashfreeEnv(st.detectedEnv);
      }
    });
  }, [isOpen, unlocked, activeTab]);

  useEffect(() => {
    if (!isOpen || !unlocked) return;
    let cancelled = false;
    const syncOverride = () => {
      getAdminRoundOverride(overrideMode, isFirebaseAdmin).then((ov) => {
        if (!cancelled) {
          setActiveOverrideNum(ov ? ov.nextWinningNumber : null);
        }
      });
    };
    syncOverride();
    const timer = setTimeout(syncOverride, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, unlocked, overrideMode, isFirebaseAdmin, currentDisplayPeriod]);

  useEffect(() => {
    if (!isOpen || !unlocked) return;
    const unsubDep = subscribeAllAdminDeposits(isFirebaseAdmin, setDeposits);
    const unsubWd = subscribeAllAdminWithdrawals(isFirebaseAdmin, setWithdrawals);
    const unsubTraffic = subscribeAdminTrafficUsers(
      isFirebaseAdmin,
      setTrafficUsers
    );
    return () => {
      unsubDep();
      unsubWd();
      unsubTraffic();
    };
  }, [isOpen, unlocked, isFirebaseAdmin]);

  useEffect(() => {
    if (!isOpen || !unlocked) return;
    const periodId = `${currentDisplayPeriod}_${overrideMode}`;
    return subscribePeriodBetsForAdmin(periodId, isFirebaseAdmin, setPeriodBets);
  }, [isOpen, unlocked, currentDisplayPeriod, overrideMode, isFirebaseAdmin]);

  const poolSummary = useMemo(() => {
    const colorMap: Record<
      ColorChoice,
      { amount: number; count: number; users: Set<string> }
    > = {
      green: { amount: 0, count: 0, users: new Set() },
      violet: { amount: 0, count: 0, users: new Set() },
      red: { amount: 0, count: 0, users: new Set() },
    };
    const numberMap: Record<number, { amount: number; count: number }> = {};
    for (let n = 0; n <= 9; n++) {
      numberMap[n] = { amount: 0, count: 0 };
    }

    let totalAmount = 0;
    const allUsers = new Set<string>();

    for (const bet of periodBets) {
      totalAmount += bet.totalAmount;
      allUsers.add(bet.userId);
      if (bet.selectionType === 'color') {
        const c = bet.selectionValue as ColorChoice;
        if (colorMap[c]) {
          colorMap[c].amount += bet.totalAmount;
          colorMap[c].count += 1;
          colorMap[c].users.add(bet.userId);
        }
      } else if (bet.selectionType === 'number') {
        const digit = Number(bet.selectionValue);
        if (digit >= 0 && digit <= 9) {
          numberMap[digit].amount += bet.totalAmount;
          numberMap[digit].count += 1;
        }
      }
    }

    return {
      totalAmount,
      totalBets: periodBets.length,
      uniqueUsers: allUsers.size,
      colors: colorMap,
      numbers: numberMap,
    };
  }, [periodBets]);

  const trafficMetrics = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const last24hMs = Date.now() - 24 * 60 * 60 * 1000;

    let oneClickCount = 0;
    let emailCount = 0;
    let googleCount = 0;
    let todayUsers = 0;
    let active24h = 0;
    let totalUserWalletBalance = 0;

    for (const u of trafficUsers) {
      if (u.source === 'one_click') oneClickCount += 1;
      else if (u.source === 'email') emailCount += 1;
      else googleCount += 1;
      if (u.createdAtMs >= todayMs) todayUsers += 1;
      if (u.lastActiveAtMs >= last24hMs) active24h += 1;
      totalUserWalletBalance += u.balance || 0;
    }

    let approvedDepositAmt = 0;
    let approvedDepositCount = 0;
    let pendingDepositAmt = 0;
    let todayDepositAmt = 0;

    for (const d of deposits) {
      if (d.status === 'approved') {
        approvedDepositAmt += d.amount;
        approvedDepositCount += 1;
        if (toMillis(d.createdAt) >= todayMs) {
          todayDepositAmt += d.amount;
        }
      } else if (d.status === 'pending') {
        pendingDepositAmt += d.amount;
      }
    }

    let paidWithdrawalAmt = 0;
    let paidWithdrawalCount = 0;
    let pendingWithdrawalAmt = 0;
    let todayWithdrawalAmt = 0;

    for (const w of withdrawals) {
      if (w.status === 'paid') {
        paidWithdrawalAmt += w.amount;
        paidWithdrawalCount += 1;
        if (toMillis(w.createdAt) >= todayMs) {
          todayWithdrawalAmt += w.amount;
        }
      } else if (w.status === 'pending') {
        pendingWithdrawalAmt += w.amount;
      }
    }

    const q = trafficSearch.trim().toLowerCase();
    const filteredUsers = q
      ? trafficUsers.filter(
          (u) =>
            u.id.toLowerCase().includes(q) ||
            u.displayName.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q)
        )
      : trafficUsers;

    return {
      totalUsers: trafficUsers.length,
      oneClickCount,
      emailCount,
      googleCount,
      todayUsers,
      active24h,
      totalUserWalletBalance,
      approvedDepositAmt,
      approvedDepositCount,
      pendingDepositAmt,
      todayDepositAmt,
      paidWithdrawalAmt,
      paidWithdrawalCount,
      pendingWithdrawalAmt,
      todayWithdrawalAmt,
      netFlow: approvedDepositAmt - paidWithdrawalAmt,
      filteredUsers: filteredUsers.slice(0, 60),
    };
  }, [trafficUsers, deposits, withdrawals, trafficSearch]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === ADMIN_PIN) {
      setUnlocked(true);
      setPin('');
    } else {
      onToast('error', 'Incorrect PIN', 'Default developer PIN is 1234.');
    }
  };

  const handleSetOverride = async (num: number | null) => {
    try {
      await setAdminRoundOverride(
        overrideMode,
        num,
        uid || SANDBOX_UID,
        isFirebaseAdmin
      );
      setActiveOverrideNum(num);
      onToast(
        'success',
        num === null
          ? 'Random result enabled'
          : `Next ${overrideMode.toUpperCase()} locked to ${num} (${getPrimaryColorForNumber(
              num
            ).toUpperCase()})`
      );
    } catch (err) {
      onToast(
        'error',
        'Override failed',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleSetColorOverride = async (color: ColorChoice | 'random') => {
    if (color === 'random') {
      await handleSetOverride(null);
      return;
    }
    const num = pickRandomNumberForColor(color);
    await handleSetOverride(num);
  };

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gwSaving) return;
    setGwSaving(true);
    try {
      await savePaymentGatewayConfig(
        {
          upiId: gatewayConfig.upiId,
          merchantName: gatewayConfig.merchantName,
          customQrDataUrl: '',
          gatewayMode: 'cashfree',
          cashfreeEnv: gwCashfreeEnv,
        },
        uid,
        isFirebaseAdmin
      );
      onToast(
        'success',
        'Cashfree Gateway Saved',
        `Active Mode: Cashfree Only (${gwCashfreeEnv.toUpperCase()})`
      );
    } catch (err) {
      onToast(
        'error',
        'Could not save gateway',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setGwSaving(false);
    }
  };

  useEffect(() => {
    if (!isFirebaseAdmin) {
      setUnlocked(false);
      setPin('');
    }
  }, [isFirebaseAdmin]);

  if (!isFirebaseAdmin) {
    return null;
  }

  const activeOverrideColor: ColorChoice | 'random' =
    activeOverrideNum === null
      ? 'random'
      : getPrimaryColorForNumber(activeOverrideNum);

  const pendingDeposits = deposits.filter((d) => d.status === 'pending');
  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending');
  const pendingPaymentsCount =
    pendingDeposits.length + pendingWithdrawals.length;
  const isFirebaseNonAdmin = Boolean(
    uid && uid !== SANDBOX_UID && !isFirebaseAdmin
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="relative z-10 w-full max-w-md bg-[#F4F6F9] h-full shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Dark Executive Header */}
            <header className="bg-slate-950 text-white px-5 pt-4 pb-4 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold tracking-tight truncate">
                      Admin Console
                    </h3>
                    <p className="text-xs text-slate-400 truncate">
                      {isFirebaseAdmin
                        ? 'Firebase Admin Verified'
                        : isFirebaseNonAdmin
                          ? 'PIN Unlocked · Player Session'
                          : 'Sandbox Local Admin'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close admin drawer"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {unlocked && (
                <div className="mt-4 grid grid-cols-5 gap-1 bg-white/10 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setActiveTab('round')}
                    className={`min-h-[38px] px-1 rounded-lg text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all ${
                      activeTab === 'round'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                    <span>Round</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('traffic')}
                    className={`min-h-[38px] px-1 rounded-lg text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all ${
                      activeTab === 'traffic'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5 shrink-0" />
                    <span>Traffic</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('payments')}
                    className={`min-h-[38px] px-1 rounded-lg text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all relative ${
                      activeTab === 'payments'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Wallet className="w-3.5 h-3.5 shrink-0" />
                    <span>Orders</span>
                    {pendingPaymentsCount > 0 && (
                      <span className="absolute -top-1 -right-0.5 px-1 rounded-full text-[9px] font-mono tabular-nums font-extrabold bg-rose-600 text-white">
                        {pendingPaymentsCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('gateway')}
                    className={`min-h-[38px] px-1 rounded-lg text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all ${
                      activeTab === 'gateway'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5 shrink-0" />
                    <span>Gateway</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className={`min-h-[38px] px-1 rounded-lg text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all ${
                      activeTab === 'settings'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Settings2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Settings</span>
                  </button>
                </div>
              )}
            </header>

            {/* Body */}
            {!unlocked ? (
              <div className="flex-1 p-5 flex items-center justify-center">
                <form
                  onSubmit={handleUnlock}
                  className="w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-slate-900">
                        Enter Admin PIN
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Use developer PIN{' '}
                        <span className="font-mono font-bold text-slate-800">
                          1234
                        </span>{' '}
                        to unlock controls
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="admin-pin-input"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Security PIN
                    </label>
                    <input
                      id="admin-pin-input"
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="••••"
                      autoFocus
                      className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-900 focus:outline-none font-mono text-lg tracking-[0.4em] text-center text-slate-900"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-bold transition-all shadow-sm"
                  >
                    Unlock Console
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {isFirebaseNonAdmin && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2.5">
                    <p className="text-xs text-amber-950 font-medium leading-relaxed">
                      Signed in as player. Sign in with{' '}
                      <span className="font-semibold">{ADMIN_EMAIL}</span> to
                      save Firestore gateway settings, approvals, and overrides.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        signInWithGoogle().catch((e) =>
                          onToast('error', e.message)
                        )
                      }
                      className="min-h-[38px] px-3.5 rounded-xl bg-amber-900 hover:bg-amber-800 text-white text-xs font-bold transition-colors"
                    >
                      Sign in as Admin
                    </button>
                  </div>
                )}

                {/* TAB 1: ROUND & LIVE POOL */}
                {activeTab === 'round' && (
                  <div className="space-y-4">
                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Live Round Pool
                          </p>
                          <h4 className="text-sm font-extrabold text-slate-900">
                            Parity #{currentDisplayPeriod}
                          </h4>
                        </div>
                        <div className="text-right">
                          <p className="text-base font-extrabold font-mono tabular-nums text-slate-900">
                            ₹
                            {poolSummary.totalAmount.toLocaleString('en-IN', {
                              minimumFractionDigits: 0,
                              maximumFractionDigits: 2,
                            })}
                          </p>
                          <p className="text-[11px] text-slate-500 flex items-center justify-end gap-1 font-medium">
                            <Users className="w-3 h-3" />
                            <span>
                              {poolSummary.uniqueUsers} players ·{' '}
                              {poolSummary.totalBets} bets
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            {
                              id: 'green',
                              label: 'Green',
                              box: 'bg-emerald-50/90 border-emerald-200 text-emerald-950',
                              fill: 'fill-emerald-600',
                              dot: 'bg-emerald-600',
                            },
                            {
                              id: 'violet',
                              label: 'Violet',
                              box: 'bg-violet-50/90 border-violet-200 text-violet-950',
                              fill: 'fill-violet-600',
                              dot: 'bg-violet-600',
                            },
                            {
                              id: 'red',
                              label: 'Red',
                              box: 'bg-rose-50/90 border-rose-200 text-rose-950',
                              fill: 'fill-rose-600',
                              dot: 'bg-rose-600',
                            },
                          ] as const
                        ).map((c) => {
                          const stat = poolSummary.colors[c.id];
                          const share =
                            poolSummary.totalAmount > 0
                              ? Math.round(
                                  (stat.amount / poolSummary.totalAmount) * 100
                                )
                              : 0;
                          return (
                            <div
                              key={c.id}
                              className={`rounded-xl border p-2.5 ${c.box}`}
                            >
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span className="flex items-center gap-1">
                                  <span
                                    className={`w-2 h-2 rounded-full ${c.dot}`}
                                  />
                                  <span>{c.label}</span>
                                </span>
                                <span className="font-mono tabular-nums opacity-80">
                                  {share}%
                                </span>
                              </div>
                              <p className="mt-1.5 text-sm font-extrabold font-mono tabular-nums">
                                ₹{stat.amount.toFixed(0)}
                              </p>
                              <p className="text-[10px] opacity-75 mt-0.5 font-mono tabular-nums">
                                {stat.users.size}u · {stat.count} bets
                              </p>
                              <svg
                                viewBox="0 0 100 4"
                                preserveAspectRatio="none"
                                className="mt-2 w-full h-1 rounded-full bg-white/80"
                                aria-hidden="true"
                              >
                                <rect
                                  x="0"
                                  y="0"
                                  width={share}
                                  height="4"
                                  className={c.fill}
                                />
                              </svg>
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
                          Number Stakes (0–9)
                        </p>
                        <div className="grid grid-cols-5 gap-1.5">
                          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                            const stat = poolSummary.numbers[num];
                            const hasStake = stat.amount > 0;
                            return (
                              <div
                                key={num}
                                className={`rounded-xl border px-1.5 py-1.5 text-center transition-colors ${
                                  hasStake
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-slate-50 text-slate-600 border-slate-200/80'
                                }`}
                              >
                                <p className="text-xs font-extrabold font-mono tabular-nums">
                                  {num}
                                </p>
                                <p className="text-[10px] font-mono tabular-nums truncate opacity-90">
                                  ₹{stat.amount.toFixed(0)}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </section>

                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <SlidersHorizontal className="w-4 h-4 text-slate-900" />
                          <h4 className="text-sm font-extrabold text-slate-900">
                            Next Round Result
                          </h4>
                        </div>
                        {activeOverrideNum !== null && (
                          <button
                            type="button"
                            onClick={() => handleSetOverride(null)}
                            className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset Random</span>
                          </button>
                        )}
                      </div>

                      <div
                        className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between text-xs font-semibold ${
                          activeOverrideNum === null
                            ? 'bg-slate-50 border-slate-200 text-slate-700'
                            : activeOverrideColor === 'green'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : activeOverrideColor === 'violet'
                                ? 'bg-violet-50 border-violet-200 text-violet-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {activeOverrideNum === null ? (
                            <Shuffle className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {activeOverrideNum === null
                              ? 'Mode: Auto Random Mix'
                              : `Locked: ${activeOverrideColor.toUpperCase()}`}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-extrabold">
                          {activeOverrideNum === null
                            ? 'FAIR RNG'
                            : `Digit #${activeOverrideNum}`}
                        </span>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 mb-2">
                          Quick Color Pick (or Random)
                        </p>
                        <div className="grid grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('random')}
                            className={`min-h-[54px] px-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.97] flex flex-col items-center justify-center gap-1 ${
                              activeOverrideColor === 'random'
                                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <Shuffle className="w-4 h-4" />
                            <span>Random</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('green')}
                            className={`min-h-[54px] px-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.97] flex flex-col items-center justify-center ${
                              activeOverrideColor === 'green'
                                ? 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-500/30 shadow-sm'
                                : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            <span>Green</span>
                            <span className="text-[10px] font-normal opacity-80">
                              1,3,7,9
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('violet')}
                            className={`min-h-[54px] px-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.97] flex flex-col items-center justify-center ${
                              activeOverrideColor === 'violet'
                                ? 'bg-violet-600 text-white border-violet-700 ring-2 ring-violet-500/30 shadow-sm'
                                : 'bg-violet-50 text-violet-900 border-violet-200 hover:bg-violet-100'
                            }`}
                          >
                            <span>Violet</span>
                            <span className="text-[10px] font-normal opacity-80">
                              0 or 5
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('red')}
                            className={`min-h-[54px] px-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.97] flex flex-col items-center justify-center ${
                              activeOverrideColor === 'red'
                                ? 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500/30 shadow-sm'
                                : 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100'
                            }`}
                          >
                            <span>Red</span>
                            <span className="text-[10px] font-normal opacity-80">
                              2,4,6,8
                            </span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 mb-2">
                          Or Lock Exact Winning Number (0–9)
                        </p>
                        <div className="grid grid-cols-5 gap-2">
                          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                            const selected = activeOverrideNum === num;
                            return (
                              <button
                                key={num}
                                type="button"
                                onClick={() => handleSetOverride(num)}
                                className={`min-h-[42px] rounded-xl font-mono tabular-nums text-sm font-extrabold border transition-all active:scale-[0.96] ${getDigitAccentClasses(
                                  num,
                                  selected
                                )}`}
                              >
                                {num}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* TAB 2: REAL-TIME TRAFFIC, DEPOSITS & WITHDRAWALS */}
                {activeTab === 'traffic' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-slate-900 text-white p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                          Real-Time Database Analytics
                        </p>
                        <h4 className="text-sm font-extrabold mt-0.5">
                          Live Traffic, Deposits &amp; Withdrawals
                        </h4>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold">
                        LIVE SYNC
                      </span>
                    </div>

                    {/* 4 KPI Cards */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                        <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-700" />
                          <span>Total Traffic (Users)</span>
                        </p>
                        <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                          {trafficMetrics.totalUsers}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">
                          1-Click: {trafficMetrics.oneClickCount} · Email:{' '}
                          {trafficMetrics.emailCount} · Google:{' '}
                          {trafficMetrics.googleCount}
                        </p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Active 24h / Today Signups
                        </p>
                        <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-emerald-700">
                          {trafficMetrics.active24h}{' '}
                          <span className="text-sm text-slate-400 font-bold">
                            / +{trafficMetrics.todayUsers}
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">
                          Active in 24h / Joined today
                        </p>
                      </div>

                      <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3.5 shadow-xs">
                        <p className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          <span>Total Deposits</span>
                        </p>
                        <p className="mt-1 text-xl font-extrabold font-mono tabular-nums text-emerald-950">
                          ₹
                          {trafficMetrics.approvedDepositAmt.toLocaleString(
                            'en-IN',
                            { maximumFractionDigits: 2 }
                          )}
                        </p>
                        <p className="text-[10px] text-emerald-800 mt-1">
                          {trafficMetrics.approvedDepositCount} approved ·
                          Pending: ₹
                          {trafficMetrics.pendingDepositAmt.toLocaleString(
                            'en-IN'
                          )}
                        </p>
                      </div>

                      <div className="bg-rose-50/80 border border-rose-200 rounded-2xl p-3.5 shadow-xs">
                        <p className="text-[11px] font-semibold text-rose-800 flex items-center gap-1">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>Total Withdrawals</span>
                        </p>
                        <p className="mt-1 text-xl font-extrabold font-mono tabular-nums text-rose-950">
                          ₹
                          {trafficMetrics.paidWithdrawalAmt.toLocaleString(
                            'en-IN',
                            { maximumFractionDigits: 2 }
                          )}
                        </p>
                        <p className="text-[10px] text-rose-800 mt-1">
                          {trafficMetrics.paidWithdrawalCount} paid · Pending: ₹
                          {trafficMetrics.pendingWithdrawalAmt.toLocaleString(
                            'en-IN'
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Today & Net Cashflow Summary */}
                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-2.5">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                        Today &amp; Net Summary
                      </h4>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                          <p className="text-[10px] text-slate-500 font-semibold">
                            Today Deposit
                          </p>
                          <p className="text-sm font-extrabold font-mono tabular-nums text-emerald-700 mt-0.5">
                            ₹
                            {trafficMetrics.todayDepositAmt.toLocaleString(
                              'en-IN'
                            )}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                          <p className="text-[10px] text-slate-500 font-semibold">
                            Today Withdraw
                          </p>
                          <p className="text-sm font-extrabold font-mono tabular-nums text-rose-600 mt-0.5">
                            ₹
                            {trafficMetrics.todayWithdrawalAmt.toLocaleString(
                              'en-IN'
                            )}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                          <p className="text-[10px] text-slate-500 font-semibold">
                            Net Flow
                          </p>
                          <p
                            className={`text-sm font-extrabold font-mono tabular-nums mt-0.5 ${
                              trafficMetrics.netFlow >= 0
                                ? 'text-emerald-700'
                                : 'text-rose-600'
                            }`}
                          >
                            ₹
                            {trafficMetrics.netFlow.toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>
                    </section>

                    {/* Live Registered Users Directory */}
                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-extrabold text-slate-900">
                          Registered Users ({trafficMetrics.totalUsers})
                        </h4>
                        <span className="text-[11px] font-mono font-bold text-slate-500">
                          Balances: ₹
                          {trafficMetrics.totalUserWalletBalance.toLocaleString(
                            'en-IN'
                          )}
                        </span>
                      </div>

                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={trafficSearch}
                          onChange={(e) => setTrafficSearch(e.target.value)}
                          placeholder="Search by 10-digit ID, name, or email"
                          className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-xs"
                        />
                      </div>

                      {trafficMetrics.filteredUsers.length === 0 ? (
                        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                          No users found in Firestore yet.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                          {trafficMetrics.filteredUsers.map((u) => (
                            <div
                              key={`${u.source}_${u.id}`}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {u.displayName}
                                  </p>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                      u.source === 'one_click'
                                        ? 'bg-indigo-100 text-indigo-800'
                                        : u.source === 'email'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {u.source === 'one_click'
                                      ? '1-Click'
                                      : u.source === 'email'
                                        ? 'Email ID'
                                        : 'Google'}
                                  </span>
                                </div>
                                <p className="text-[11px] font-mono text-slate-600 truncate mt-0.5">
                                  {u.id}
                                  {u.email ? ` · ${u.email}` : ''}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-xs font-extrabold font-mono tabular-nums text-slate-900">
                                  ₹{u.balance.toFixed(2)}
                                </p>
                                <p className="text-[10px] text-slate-500 font-mono">
                                  Dep ₹{u.totalDeposited}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 3: PENDING DEPOSITS & WITHDRAWALS */}
                {activeTab === 'payments' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <ArrowDownLeft className="w-4 h-4" />
                          <span>Pending Deposits</span>
                        </div>
                        <p className="mt-1.5 text-xl font-extrabold font-mono tabular-nums text-slate-900">
                          {pendingDeposits.length}
                        </p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                          <ArrowUpRight className="w-4 h-4" />
                          <span>Pending Withdraws</span>
                        </div>
                        <p className="mt-1.5 text-xl font-extrabold font-mono tabular-nums text-slate-900">
                          {pendingWithdrawals.length}
                        </p>
                      </div>
                    </div>

                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        Cashfree Deposits ({pendingDeposits.length})
                      </h4>
                      {pendingDeposits.length === 0 ? (
                        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                          No pending deposits right now.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {pendingDeposits.map((dep) => (
                            <div
                              key={dep.depositId}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono tabular-nums font-extrabold text-slate-900 text-base">
                                  ₹{dep.amount.toFixed(2)}
                                </span>
                                <span className="font-mono tabular-nums text-xs font-semibold text-slate-600 bg-white px-2 py-1 rounded-lg border border-slate-200">
                                  UTR: {dep.utr}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {dep.userEmail} · {dep.upiId}
                              </p>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === dep.depositId}
                                  onClick={async () => {
                                    setBusyId(dep.depositId);
                                    try {
                                      await approveDepositAtomic(
                                        dep,
                                        isFirebaseAdmin
                                      );
                                      onToast(
                                        'success',
                                        `Approved ₹${dep.amount}`,
                                        'Credited wallet atomically.'
                                      );
                                    } catch (err) {
                                      onToast(
                                        'error',
                                        'Approval failed',
                                        err instanceof Error
                                          ? err.message
                                          : undefined
                                      );
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1 transition-colors"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === dep.depositId}
                                  onClick={async () => {
                                    setBusyId(dep.depositId);
                                    try {
                                      await rejectDepositAtomic(
                                        dep,
                                        isFirebaseAdmin
                                      );
                                      onToast('info', 'Deposit rejected');
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="min-h-[40px] rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-bold transition-colors"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        Withdrawal Queue ({pendingWithdrawals.length})
                      </h4>
                      {pendingWithdrawals.length === 0 ? (
                        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                          No pending withdrawal requests.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {pendingWithdrawals.map((wd) => (
                            <div
                              key={wd.withdrawalId}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono tabular-nums font-extrabold text-slate-900 text-base">
                                  ₹{wd.amount.toFixed(2)}
                                </span>
                                <span className="font-mono text-xs font-semibold text-slate-700 truncate max-w-[175px] bg-white px-2 py-1 rounded-lg border border-slate-200">
                                  {wd.upiId}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === wd.withdrawalId}
                                  onClick={async () => {
                                    setBusyId(wd.withdrawalId);
                                    try {
                                      await markWithdrawalPaidAtomic(
                                        wd,
                                        isFirebaseAdmin
                                      );
                                      onToast('success', 'Marked as Paid');
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                                >
                                  Mark Paid
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === wd.withdrawalId}
                                  onClick={async () => {
                                    setBusyId(wd.withdrawalId);
                                    try {
                                      await rejectWithdrawalAtomic(
                                        wd,
                                        isFirebaseAdmin
                                      );
                                      onToast(
                                        'info',
                                        'Rejected & refunded to wallet'
                                      );
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="min-h-[40px] rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-bold transition-colors"
                                >
                                  Reject &amp; Refund
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 3: CASHFREE PAYMENT GATEWAY ONLY */}
                {activeTab === 'gateway' && (
                  <form onSubmit={handleSaveGateway} className="space-y-4">
                    {/* Active Deposit Method Banner */}
                    <section className="rounded-2xl bg-gradient-to-br from-violet-950 via-slate-900 to-slate-950 text-white p-4 shadow-sm space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/30 text-violet-300 flex items-center justify-center shrink-0">
                            <CreditCard className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                              Active Deposit Gateway
                            </p>
                            <h4 className="text-sm font-extrabold">
                              Cashfree Payment Gateway
                            </h4>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border ${
                            cashfreeServerStatus.configured
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                              : 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                          }`}
                        >
                          {cashfreeServerStatus.configured
                            ? `Connected (${cashfreeServerStatus.appIdPreview})`
                            : 'Secrets Required'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Players see only <strong>Cashfree Checkout</strong> (UPI Intent, GPay, PhonePe, Paytm, Cards &amp; NetBanking) on Recharge.
                      </p>
                    </section>

                    {/* Cashfree Environment & API Check */}
                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
                      <div>
                        <p className="text-xs font-bold text-slate-800 mb-1.5">
                          Cashfree Environment
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                          {(
                            [
                              { id: 'sandbox', label: 'Sandbox (Test)' },
                              { id: 'production', label: 'Production (Live)' },
                            ] as { id: CashfreeEnv; label: string }[]
                          ).map((env) => (
                            <button
                              key={env.id}
                              type="button"
                              onClick={() => {
                                setGwCashfreeEnv(env.id);
                                setCfTestResult(null);
                              }}
                              className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition-all ${
                                gwCashfreeEnv === env.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {env.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={cfTesting}
                          onClick={async () => {
                            setCfTesting(true);
                            try {
                              const res = await testCashfreeConnection(gwCashfreeEnv);
                              setCfTestResult({ ok: res.ok, message: res.message });
                              onToast(
                                res.ok ? 'success' : 'warning',
                                res.ok ? 'Cashfree API Verified' : 'Cashfree Check',
                                res.message
                              );
                            } finally {
                              setCfTesting(false);
                            }
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                        >
                          {cfTesting
                            ? 'Testing Cashfree Connection...'
                            : `Test Cashfree API (${gwCashfreeEnv.toUpperCase()})`}
                        </button>
                      </div>

                      {cfTestResult && (
                        <div
                          className={`rounded-xl border p-3 text-xs font-medium ${
                            cfTestResult.ok
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-rose-50 border-rose-200 text-rose-900'
                          }`}
                        >
                          {cfTestResult.message}
                        </div>
                      )}

                      {typeof window !== 'undefined' && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                          <p className="text-[11px] font-bold text-slate-700">
                            Cashfree Webhook URL (Dashboard &rarr; Developers &rarr; Webhooks)
                          </p>
                          <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                            <span className="text-[11px] font-mono text-slate-700 truncate">
                              {`${window.location.origin}/api/cashfree/webhook`}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                const url = `${window.location.origin}/api/cashfree/webhook`;
                                await navigator.clipboard.writeText(url).catch(() => {});
                                onToast('success', 'Webhook URL copied');
                              }}
                              className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-800 shrink-0"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 leading-relaxed">
                        For security, add{' '}
                        <span className="font-mono font-bold text-slate-800">
                          CASHFREE_APP_ID
                        </span>{' '}
                        and{' '}
                        <span className="font-mono font-bold text-slate-800">
                          CASHFREE_SECRET_KEY
                        </span>{' '}
                        in AI Studio <strong>Secrets</strong>. Keys stay strictly on the backend server.
                      </div>
                    </section>

                    <button
                      type="submit"
                      disabled={gwSaving}
                      className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {gwSaving ? 'Saving Cashfree Settings...' : 'Save Cashfree Settings'}
                      </span>
                    </button>
                  </form>
                )}

                {/* TAB 4: SETTINGS & SANDBOX */}
                {activeTab === 'settings' && (
                  <div className="space-y-4">
                    {(!uid || uid === SANDBOX_UID) && (
                      <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            Sandbox Quick Credit
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Add instant demo funds to test bets
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await creditSandboxTestFunds(1000);
                            onToast('success', 'Added ₹1,000 test credit');
                          }}
                          className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
                        >
                          <PlusCircle className="w-4 h-4" />
                          <span>+₹1,000</span>
                        </button>
                      </section>
                    )}

                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">
                          RNG &amp; Service Fee Settings
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Same draw rules apply to both Sandbox and live
                          accounts.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Random Engine Mode
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                          {(
                            [
                              {
                                id: 'crypto_uniform',
                                label: 'Balanced 3-Color Mix',
                              },
                              { id: 'deterministic', label: 'Test Seed RNG' },
                            ] as { id: RngMode; label: string }[]
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                updateGameSettings({ rngMode: opt.id });
                                onToast('success', `RNG set to ${opt.label}`);
                              }}
                              className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition-all ${
                                gameSettings.rngMode === opt.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            Disclosed Service Fee
                          </span>
                          <span className="font-mono tabular-nums font-extrabold text-slate-900">
                            {gameSettings.serviceFeePercent}%
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {[0, 1, 2, 3, 5].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                updateGameSettings({ serviceFeePercent: pct });
                                onToast(
                                  'info',
                                  `Service fee updated to ${pct}%`,
                                  'Visible in Bet Slip & Rules.'
                                );
                              }}
                              className={`min-h-[40px] rounded-xl text-xs font-mono tabular-nums font-bold border transition-all ${
                                gameSettings.serviceFeePercent === pct
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {pct}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between">
                        <span>Color Payout: 2x / 1.5x</span>
                        <span>Violet: 4.5x · Digit: 9x</span>
                      </div>
                    </section>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
