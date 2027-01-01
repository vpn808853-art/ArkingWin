import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  Headphones,
  KeyRound,
  Lock,
  Plane,
  PlusCircle,
  QrCode,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Upload,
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
  buildUpiDeepLink,
  generateUpiQrDataUrl,
  isValidUpiHandle,
  markWithdrawalPaidAtomic,
  rejectDepositAtomic,
  rejectWithdrawalAtomic,
  savePaymentGatewayConfig,
  subscribeAllAdminDeposits,
  subscribeAllAdminWithdrawals,
} from '../services/upiService';
import { saveCustomerSupportConfig } from '../services/supportService';
import {
  AdminTrafficUser,
  creditSandboxTestFunds,
  subscribeAdminTrafficUsers,
  subscribePeriodBetsForAdmin,
  toMillis,
} from '../services/walletService';
import {
  BetOrder,
  ColorChoice,
  CustomerSupportConfig,
  GameMode,
  GameSettings,
  PaymentGatewayConfig,
  RngMode,
  ToastKind,
  UpiDeposit,
  UpiWithdrawal,
} from '../types/game';
import { PaymentMethodTag } from './PaymentMethodIcon';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminAviatorTab } from './AdminAviatorTab';

interface AdminPanelProps {
  isOpen: boolean;
  uid: string | null;
  isFirebaseAdmin: boolean;
  activeMode: GameMode;
  currentDisplayPeriod: string;
  gameSettings: GameSettings;
  gatewayConfig: PaymentGatewayConfig;
  supportConfig: CustomerSupportConfig;
  onClose: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

type AdminTab = 'round' | 'aviator' | 'traffic' | 'users' | 'payments' | 'gateway' | 'settings';

const ADMIN_PIN = '1234';

function getDigitAccentClasses(num: number, selected: boolean): string {
  if (selected) {
    if (num === 0) {
      return 'bg-[linear-gradient(135deg,#f43f5e_50%,#8b5cf6_50%)] text-white border-b-[4px] border-violet-950 ring-2 ring-slate-900/80 shadow-[0_6px_14px_-4px_rgba(124,58,237,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] -translate-y-[1px] active:translate-y-[2px] active:border-b-[1px]';
    }
    if (num === 5) {
      return 'bg-[linear-gradient(135deg,#10b981_50%,#8b5cf6_50%)] text-white border-b-[4px] border-emerald-950 ring-2 ring-slate-900/80 shadow-[0_6px_14px_-4px_rgba(16,185,129,0.5),inset_0_1px_0_rgba(255,255,255,0.45)] -translate-y-[1px] active:translate-y-[2px] active:border-b-[1px]';
    }
    if (num % 2 === 1) {
      return 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border border-emerald-500 border-b-[4px] border-b-emerald-800 shadow-[0_6px_14px_-4px_rgba(5,150,105,0.55),inset_0_1px_0_rgba(255,255,255,0.4)] -translate-y-[1px] active:translate-y-[2px] active:border-b-[1px]';
    }
    return 'bg-gradient-to-b from-rose-400 to-rose-600 text-white border border-rose-500 border-b-[4px] border-b-rose-800 shadow-[0_6px_14px_-4px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.4)] -translate-y-[1px] active:translate-y-[2px] active:border-b-[1px]';
  }
  if (num === 0 || num === 5) {
    return 'bg-gradient-to-b from-white to-violet-50/90 text-violet-900 border border-violet-200 border-b-[3px] border-b-violet-300 hover:from-violet-50 shadow-[0_3px_8px_-3px_rgba(124,58,237,0.2),inset_0_1px_0_#fff] active:translate-y-[2px] active:border-b-[1px]';
  }
  if (num % 2 === 1) {
    return 'bg-gradient-to-b from-white to-emerald-50/90 text-emerald-900 border border-emerald-200 border-b-[3px] border-b-emerald-300 hover:from-emerald-50 shadow-[0_3px_8px_-3px_rgba(5,150,105,0.18),inset_0_1px_0_#fff] active:translate-y-[2px] active:border-b-[1px]';
  }
  return 'bg-gradient-to-b from-white to-rose-50/90 text-rose-900 border border-rose-200 border-b-[3px] border-b-rose-300 hover:from-rose-50 shadow-[0_3px_8px_-3px_rgba(225,29,72,0.18),inset_0_1px_0_#fff] active:translate-y-[2px] active:border-b-[1px]';
}

export function AdminPanel({
  isOpen,
  uid,
  isFirebaseAdmin,
  activeMode,
  currentDisplayPeriod,
  gameSettings,
  gatewayConfig,
  supportConfig,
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
  const [selectedManageUserId, setSelectedManageUserId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // UPI & Merchant QR Gateway State
  const [gwMerchantName, setGwMerchantName] = useState(
    gatewayConfig.merchantName
  );
  const [gwUpiId, setGwUpiId] = useState(gatewayConfig.upiId);
  const [gwCustomQr, setGwCustomQr] = useState(gatewayConfig.customQrDataUrl);
  const [gwPreviewQr, setGwPreviewQr] = useState('');
  const [gwSaving, setGwSaving] = useState(false);

  // Customer Support State
  const [supTelegram, setSupTelegram] = useState(supportConfig.telegramLink);
  const [supWhatsapp, setSupWhatsapp] = useState(supportConfig.whatsappLink);
  const [supEmail, setSupEmail] = useState(supportConfig.supportEmail);
  const [supNote, setSupNote] = useState(supportConfig.supportNote);
  const [supSaving, setSupSaving] = useState(false);
  const [customCreditStr, setCustomCreditStr] = useState('1');

  useEffect(() => {
    setGwMerchantName(gatewayConfig.merchantName);
    setGwUpiId(gatewayConfig.upiId);
    setGwCustomQr(gatewayConfig.customQrDataUrl);
  }, [gatewayConfig]);

  useEffect(() => {
    setSupTelegram(supportConfig.telegramLink);
    setSupWhatsapp(supportConfig.whatsappLink);
    setSupEmail(supportConfig.supportEmail);
    setSupNote(supportConfig.supportNote);
  }, [supportConfig]);

  useEffect(() => {
    if (!isOpen || !unlocked || activeTab !== 'gateway') return;
    if (gwCustomQr) {
      setGwPreviewQr(gwCustomQr);
      return;
    }
    if (!isValidUpiHandle(gwUpiId)) {
      setGwPreviewQr('');
      return;
    }
    let active = true;
    const link = buildUpiDeepLink(
      100,
      'PREVIEW',
      gwUpiId.trim(),
      gwMerchantName.trim() || 'ArkingWin Wallet'
    );
    generateUpiQrDataUrl(link)
      .then((url) => {
        if (active) setGwPreviewQr(url);
      })
      .catch(() => {
        if (active) setGwPreviewQr('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, unlocked, activeTab, gwCustomQr, gwUpiId, gwMerchantName]);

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

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      onToast(
        'warning',
        'Invalid image format',
        'Please upload a PNG, JPG, or WebP QR image.'
      );
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      const img = new Image();
      const compressed = await new Promise<string>((resolve, reject) => {
        img.onload = () => {
          const maxDim = 640;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas unavailable.'));
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          let out = canvas.toDataURL('image/webp', 0.85);
          if (out.length > 420000) {
            out = canvas.toDataURL('image/jpeg', 0.72);
          }
          if (out.length > 440000) {
            reject(new Error('QR image is too large. Please crop closer and retry.'));
            return;
          }
          resolve(out);
        };
        img.onerror = () => reject(new Error('Could not decode QR image.'));
        img.src = dataUrl;
      });
      setGwCustomQr(compressed);
      onToast('success', 'QR image ready', 'Tap Save UPI & QR Settings to apply.');
    } catch (err) {
      onToast(
        'error',
        'QR upload failed',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gwSaving) return;
    setGwSaving(true);
    try {
      await savePaymentGatewayConfig(
        {
          upiId: gwUpiId.trim(),
          merchantName: gwMerchantName.trim(),
          customQrDataUrl: gwCustomQr,
          gatewayMode: 'upi_qr',
          cashfreeEnv: gatewayConfig.cashfreeEnv,
        },
        uid,
        isFirebaseAdmin
      );
      onToast(
        'success',
        'UPI & QR Settings Saved',
        `Active UPI: ${gwUpiId.trim()}`
      );
    } catch (err) {
      onToast(
        'error',
        'Could not save UPI settings',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setGwSaving(false);
    }
  };

  const handleSaveSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supSaving) return;
    setSupSaving(true);
    try {
      await saveCustomerSupportConfig(
        {
          telegramLink: supTelegram,
          whatsappLink: supWhatsapp,
          supportEmail: supEmail,
          supportNote: supNote,
        },
        uid,
        isFirebaseAdmin
      );
      onToast(
        'success',
        'Customer Support Saved',
        'Telegram, WhatsApp & Email links updated for all users.'
      );
    } catch (err) {
      onToast(
        'error',
        'Could not save support settings',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSupSaving(false);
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
            className="relative z-10 w-full max-w-md bg-[#EBF0F5] h-full shadow-[0_0_50px_rgba(7,17,31,0.55)] flex flex-col overflow-hidden"
          >
            {/* 3D Royal Obsidian & Emerald Executive Header */}
            <header className="relative bg-gradient-to-br from-[#07111F] via-[#0D2133] to-[#082E2B] text-white px-4 pt-4 pb-4 shrink-0 shadow-[0_10px_28px_-10px_rgba(7,17,31,0.65)] overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-10 w-36 h-36 rounded-full bg-emerald-500/20 blur-2xl"
              />
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 border-b-[3px] border-emerald-900 text-slate-950 flex items-center justify-center shrink-0 shadow-[0_6px_16px_-4px_rgba(16,185,129,0.55),inset_0_1px_0_rgba(255,255,255,0.55)]">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold tracking-tight truncate">
                      Admin Console
                    </h3>
                    <p className="text-[11px] font-semibold text-emerald-300/90 truncate">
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
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 border-b-[3px] border-b-black/40 text-white flex items-center justify-center transition-all active:translate-y-[1px] active:border-b-[1px] shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {unlocked && (
                <div className="relative mt-4 flex items-center gap-1.5 overflow-x-auto bg-black/35 p-1.5 rounded-2xl ring-1 ring-white/10 shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)]">
                  {(
                    [
                      {
                        id: 'round' as AdminTab,
                        label: 'Round',
                        Icon: BarChart3,
                        iconActive: 'text-emerald-700',
                        iconIdle: 'text-emerald-300',
                        lip: 'border-b-emerald-600',
                      },
                      {
                        id: 'aviator' as AdminTab,
                        label: 'Aviator',
                        Icon: Plane,
                        iconActive: 'text-rose-700',
                        iconIdle: 'text-rose-300',
                        lip: 'border-b-rose-600',
                      },
                      {
                        id: 'traffic' as AdminTab,
                        label: 'Traffic',
                        Icon: Activity,
                        iconActive: 'text-sky-700',
                        iconIdle: 'text-sky-300',
                        lip: 'border-b-sky-600',
                      },
                      {
                        id: 'users' as AdminTab,
                        label: 'Users',
                        Icon: Users,
                        iconActive: 'text-indigo-700',
                        iconIdle: 'text-indigo-300',
                        lip: 'border-b-indigo-600',
                      },
                      {
                        id: 'payments' as AdminTab,
                        label: 'Orders',
                        Icon: Wallet,
                        iconActive: 'text-amber-700',
                        iconIdle: 'text-amber-300',
                        lip: 'border-b-amber-500',
                      },
                      {
                        id: 'gateway' as AdminTab,
                        label: 'UPI QR',
                        Icon: QrCode,
                        iconActive: 'text-teal-700',
                        iconIdle: 'text-teal-300',
                        lip: 'border-b-teal-600',
                      },
                      {
                        id: 'settings' as AdminTab,
                        label: 'Settings',
                        Icon: Settings2,
                        iconActive: 'text-violet-700',
                        iconIdle: 'text-violet-300',
                        lip: 'border-b-violet-600',
                      },
                    ] as const
                  ).map(({ id, label, Icon, iconActive, iconIdle, lip }) => {
                    const isActive = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveTab(id)}
                        className={`relative min-h-[54px] min-w-[56px] flex-1 px-1.5 py-1.5 rounded-xl text-[10px] font-extrabold flex flex-col items-center justify-center gap-1 transition-all duration-150 shrink-0 ${
                          isActive
                            ? `bg-gradient-to-b from-white to-slate-100 text-slate-950 border-b-[3px] ${lip} -translate-y-[2px] shadow-[0_6px_14px_-3px_rgba(0,0,0,0.55),inset_0_1px_0_#ffffff]`
                            : 'bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 border border-white/10 border-b-[2px] border-b-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] active:translate-y-[1px]'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors ${
                            isActive ? 'bg-slate-100' : 'bg-white/10'
                          }`}
                        >
                          <Icon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? iconActive : iconIdle
                            }`}
                          />
                        </span>
                        <span className="leading-none tracking-tight">
                          {label}
                        </span>
                        {id === 'payments' && pendingPaymentsCount > 0 && (
                          <span className="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-mono tabular-nums font-extrabold bg-gradient-to-b from-rose-400 to-rose-600 text-white border border-rose-200 shadow-[0_3px_8px_rgba(225,29,72,0.55)] flex items-center justify-center">
                            {pendingPaymentsCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </header>

            {/* Body */}
            {!unlocked ? (
              <div className="flex-1 p-5 flex items-center justify-center">
                <form
                  onSubmit={handleUnlock}
                  className="w-full bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-6 shadow-[0_14px_30px_-14px_rgba(10,22,40,0.3),inset_0_1px_0_#fff] space-y-5"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0A1628] to-[#0A3431] border-b-[3px] border-emerald-700 text-emerald-300 flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(10,22,40,0.45)]">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-extrabold text-slate-900">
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
                      className="block text-xs font-bold text-slate-700"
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
                      className="w-full min-h-[50px] px-4 rounded-2xl border border-slate-200 bg-slate-100/80 shadow-[inset_0_2px_4px_rgba(15,23,42,0.08)] focus:bg-white focus:border-emerald-600 focus:outline-none font-mono text-lg tracking-[0.4em] text-center text-slate-900"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[48px] rounded-2xl bg-gradient-to-b from-[#0F2537] to-[#0A1628] border-b-[4px] border-emerald-700 hover:opacity-95 active:translate-y-[2px] active:border-b-[1px] text-white text-sm font-extrabold transition-all shadow-[0_8px_18px_-6px_rgba(10,22,40,0.5)]"
                  >
                    Unlock Console
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-safe">
                {isFirebaseNonAdmin && (
                  <div className="rounded-2xl border border-amber-200 border-b-[3px] border-b-amber-300 bg-gradient-to-b from-amber-50 to-amber-100/70 p-4 space-y-2.5 shadow-xs">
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
                      className="min-h-[38px] px-3.5 rounded-xl bg-amber-900 border-b-[3px] border-amber-950 hover:bg-amber-800 text-white text-xs font-bold transition-all active:translate-y-[1px]"
                    >
                      Sign in as Admin
                    </button>
                  </div>
                )}

                {/* TAB 1: ROUND & LIVE POOL */}
                {activeTab === 'round' && (
                  <div className="space-y-4">
                    <section className="bg-gradient-to-b from-white to-slate-50/90 border border-slate-200/90 border-b-[4px] border-b-slate-300/90 rounded-3xl p-4 shadow-[0_10px_24px_-12px_rgba(10,22,40,0.22),inset_0_1px_0_#fff] space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                            Live Round Pool
                          </p>
                          <h4 className="text-sm font-extrabold text-slate-900">
                            Parity #{currentDisplayPeriod}
                          </h4>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-extrabold font-mono tabular-nums text-slate-900">
                            ₹
                            {poolSummary.totalAmount.toLocaleString('en-IN', {
                              minimumFractionDigits: 0,
                              maximumFractionDigits: 2,
                            })}
                          </p>
                          <p className="text-[11px] text-slate-500 flex items-center justify-end gap-1 font-semibold">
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
                              box: 'bg-gradient-to-b from-emerald-50 to-emerald-100/80 border-emerald-200 border-b-[3px] border-b-emerald-400 text-emerald-950 shadow-[0_5px_12px_-6px_rgba(5,150,105,0.35),inset_0_1px_0_#fff]',
                              fill: 'fill-emerald-500',
                              dot: 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]',
                            },
                            {
                              id: 'violet',
                              label: 'Violet',
                              box: 'bg-gradient-to-b from-violet-50 to-violet-100/80 border-violet-200 border-b-[3px] border-b-violet-400 text-violet-950 shadow-[0_5px_12px_-6px_rgba(124,58,237,0.35),inset_0_1px_0_#fff]',
                              fill: 'fill-violet-500',
                              dot: 'bg-violet-500 shadow-[0_0_6px_rgba(139,92,246,0.7)]',
                            },
                            {
                              id: 'red',
                              label: 'Red',
                              box: 'bg-gradient-to-b from-rose-50 to-rose-100/80 border-rose-200 border-b-[3px] border-b-rose-400 text-rose-950 shadow-[0_5px_12px_-6px_rgba(225,29,72,0.35),inset_0_1px_0_#fff]',
                              fill: 'fill-rose-500',
                              dot: 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.7)]',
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
                              className={`rounded-2xl border p-2.5 ${c.box}`}
                            >
                              <div className="flex items-center justify-between text-[11px] font-extrabold">
                                <span className="flex items-center gap-1.5">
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
                              <p className="text-[10px] opacity-75 mt-0.5 font-mono tabular-nums font-semibold">
                                {stat.users.size}u · {stat.count} bets
                              </p>
                              <svg
                                viewBox="0 0 100 4"
                                preserveAspectRatio="none"
                                className="mt-2 w-full h-1.5 rounded-full bg-white/85"
                                aria-hidden="true"
                              >
                                <rect
                                  x="0"
                                  y="0"
                                  width={share}
                                  height="4"
                                  rx="2"
                                  className={c.fill}
                                />
                              </svg>
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <p className="text-[11px] font-bold text-slate-600 mb-2">
                          Number Stakes (0–9)
                        </p>
                        <div className="grid grid-cols-5 gap-2">
                          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                            const stat = poolSummary.numbers[num];
                            const hasStake = stat.amount > 0;
                            return (
                              <div
                                key={num}
                                className={`rounded-2xl border px-1.5 py-2 text-center transition-all ${
                                  hasStake
                                    ? 'bg-gradient-to-b from-[#0F2537] to-[#0A1628] text-white border-slate-800 border-b-[3px] border-b-emerald-500 shadow-[0_6px_12px_-4px_rgba(10,22,40,0.45)]'
                                    : 'bg-gradient-to-b from-white to-slate-100/80 text-slate-700 border-slate-200 border-b-[3px] border-b-slate-300 shadow-[0_3px_8px_-4px_rgba(15,23,42,0.16),inset_0_1px_0_#fff]'
                                }`}
                              >
                                <p className="text-xs font-extrabold font-mono tabular-nums">
                                  {num}
                                </p>
                                <p className="text-[10px] font-mono tabular-nums truncate opacity-85">
                                  ₹{stat.amount.toFixed(0)}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </section>

                    <section className="bg-gradient-to-b from-white to-slate-50/90 border border-slate-200/90 border-b-[4px] border-b-slate-300/90 rounded-3xl p-4 shadow-[0_10px_24px_-12px_rgba(10,22,40,0.22),inset_0_1px_0_#fff] space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0A1628] to-[#0A3431] text-emerald-300 flex items-center justify-center shadow-xs">
                            <SlidersHorizontal className="w-4 h-4" />
                          </div>
                          <h4 className="text-sm font-extrabold text-slate-900">
                            Next Round Result
                          </h4>
                        </div>
                        {activeOverrideNum !== null && (
                          <button
                            type="button"
                            onClick={() => handleSetOverride(null)}
                            className="text-xs font-extrabold text-rose-600 hover:text-rose-700 flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>

                      <div
                        className={`rounded-2xl px-3.5 py-2.5 border border-b-[3px] flex items-center justify-between text-xs font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] ${
                          activeOverrideNum === null
                            ? 'bg-slate-100/90 border-slate-200 border-b-slate-300 text-slate-700'
                            : activeOverrideColor === 'green'
                              ? 'bg-emerald-50 border-emerald-200 border-b-emerald-400 text-emerald-900'
                              : activeOverrideColor === 'violet'
                                ? 'bg-violet-50 border-violet-200 border-b-violet-400 text-violet-900'
                                : 'bg-rose-50 border-rose-200 border-b-rose-400 text-rose-900'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {activeOverrideNum === null ? (
                            <Shuffle className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {activeOverrideNum === null
                              ? 'Auto Random Mix'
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
                        <p className="text-[11px] font-bold text-slate-600 mb-2">
                          Quick Color Pick (3D Control)
                        </p>
                        <div className="grid grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('random')}
                            className={`min-h-[58px] px-2 rounded-2xl text-xs font-extrabold border transition-all flex flex-col items-center justify-center gap-1 active:translate-y-[2px] active:border-b-[1px] ${
                              activeOverrideColor === 'random'
                                ? 'bg-gradient-to-b from-[#0F2537] to-[#0A1628] text-white border-slate-800 border-b-[4px] border-b-emerald-500 shadow-[0_6px_14px_-4px_rgba(10,22,40,0.45)] -translate-y-[1px]'
                                : 'bg-gradient-to-b from-white to-slate-100 text-slate-700 border-slate-200 border-b-[3px] border-b-slate-300 shadow-xs'
                            }`}
                          >
                            <Shuffle className="w-4 h-4" />
                            <span>Random</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('green')}
                            className={`min-h-[58px] px-2 rounded-2xl text-xs font-extrabold border transition-all flex flex-col items-center justify-center active:translate-y-[2px] active:border-b-[1px] ${
                              activeOverrideColor === 'green'
                                ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border-emerald-500 border-b-[4px] border-b-emerald-800 shadow-[0_6px_14px_-4px_rgba(5,150,105,0.55)] -translate-y-[1px]'
                                : 'bg-gradient-to-b from-emerald-50 to-emerald-100/80 text-emerald-900 border-emerald-200 border-b-[3px] border-b-emerald-300 shadow-xs'
                            }`}
                          >
                            <span>Green</span>
                            <span className="text-[10px] font-semibold opacity-80">
                              1,3,7,9
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('violet')}
                            className={`min-h-[58px] px-2 rounded-2xl text-xs font-extrabold border transition-all flex flex-col items-center justify-center active:translate-y-[2px] active:border-b-[1px] ${
                              activeOverrideColor === 'violet'
                                ? 'bg-gradient-to-b from-violet-400 to-violet-600 text-white border-violet-500 border-b-[4px] border-b-violet-800 shadow-[0_6px_14px_-4px_rgba(124,58,237,0.55)] -translate-y-[1px]'
                                : 'bg-gradient-to-b from-violet-50 to-violet-100/80 text-violet-900 border-violet-200 border-b-[3px] border-b-violet-300 shadow-xs'
                            }`}
                          >
                            <span>Violet</span>
                            <span className="text-[10px] font-semibold opacity-80">
                              0 or 5
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('red')}
                            className={`min-h-[58px] px-2 rounded-2xl text-xs font-extrabold border transition-all flex flex-col items-center justify-center active:translate-y-[2px] active:border-b-[1px] ${
                              activeOverrideColor === 'red'
                                ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white border-rose-500 border-b-[4px] border-b-rose-800 shadow-[0_6px_14px_-4px_rgba(225,29,72,0.55)] -translate-y-[1px]'
                                : 'bg-gradient-to-b from-rose-50 to-rose-100/80 text-rose-900 border-rose-200 border-b-[3px] border-b-rose-300 shadow-xs'
                            }`}
                          >
                            <span>Red</span>
                            <span className="text-[10px] font-semibold opacity-80">
                              2,4,6,8
                            </span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <p className="text-[11px] font-bold text-slate-600 mb-2">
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
                                className={`min-h-[44px] rounded-2xl font-mono tabular-nums text-sm font-extrabold transition-all ${getDigitAccentClasses(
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

                {/* TAB: LIVE AVIATOR CONTROL */}
                {activeTab === 'aviator' && (
                  <AdminAviatorTab
                    adminUid={uid}
                    isFirebaseAdmin={isFirebaseAdmin}
                    onToast={onToast}
                  />
                )}

                {/* TAB 2: REAL-TIME TRAFFIC, DEPOSITS & WITHDRAWALS */}
                {activeTab === 'traffic' && (
                  <div className="space-y-4">
                    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#07111F] via-[#0F2537] to-[#0A3431] border-b-[4px] border-emerald-700 text-white p-4 flex items-center justify-between gap-3 shadow-[0_12px_24px_-10px_rgba(10,22,40,0.5)]">
                      <div className="relative">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                          Real-Time Analytics
                        </p>
                        <h4 className="text-sm font-extrabold mt-0.5">
                          Live Traffic &amp; Cashflow
                        </h4>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-extrabold shadow-xs shrink-0">
                        LIVE SYNC
                      </span>
                    </div>

                    {/* 4 Raised 3D KPI Cards */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-sky-400 rounded-2xl p-3.5 shadow-[0_8px_18px_-10px_rgba(10,22,40,0.22),inset_0_1px_0_#fff]">
                        <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-sky-600" />
                          <span>Total Users</span>
                        </p>
                        <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                          {trafficMetrics.totalUsers}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1 truncate">
                          1C:{trafficMetrics.oneClickCount} · Em:{trafficMetrics.emailCount} · G:{trafficMetrics.googleCount}
                        </p>
                      </div>

                      <div className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-emerald-400 rounded-2xl p-3.5 shadow-[0_8px_18px_-10px_rgba(10,22,40,0.22),inset_0_1px_0_#fff]">
                        <p className="text-[11px] font-bold text-slate-500">
                          Active 24h / Today
                        </p>
                        <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-emerald-700">
                          {trafficMetrics.active24h}{' '}
                          <span className="text-sm text-slate-400 font-bold">
                            / +{trafficMetrics.todayUsers}
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">
                          Active / Joined today
                        </p>
                      </div>

                      <div className="bg-gradient-to-b from-emerald-50 to-emerald-100/75 border border-emerald-200 border-b-[4px] border-b-emerald-500 rounded-2xl p-3.5 shadow-[0_8px_18px_-10px_rgba(5,150,105,0.28),inset_0_1px_0_#fff]">
                        <p className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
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
                        <p className="text-[10px] text-emerald-800 mt-1 truncate">
                          {trafficMetrics.approvedDepositCount} ok · Pend ₹
                          {trafficMetrics.pendingDepositAmt.toLocaleString('en-IN')}
                        </p>
                      </div>

                      <div className="bg-gradient-to-b from-rose-50 to-rose-100/75 border border-rose-200 border-b-[4px] border-b-rose-500 rounded-2xl p-3.5 shadow-[0_8px_18px_-10px_rgba(225,29,72,0.28),inset_0_1px_0_#fff]">
                        <p className="text-[11px] font-bold text-rose-800 flex items-center gap-1">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>Total Withdraws</span>
                        </p>
                        <p className="mt-1 text-xl font-extrabold font-mono tabular-nums text-rose-950">
                          ₹
                          {trafficMetrics.paidWithdrawalAmt.toLocaleString(
                            'en-IN',
                            { maximumFractionDigits: 2 }
                          )}
                        </p>
                        <p className="text-[10px] text-rose-800 mt-1 truncate">
                          {trafficMetrics.paidWithdrawalCount} paid · Pend ₹
                          {trafficMetrics.pendingWithdrawalAmt.toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>

                    {/* Today & Net Cashflow Summary */}
                    <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_22px_-12px_rgba(10,22,40,0.2),inset_0_1px_0_#fff] space-y-2.5">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Today &amp; Net Summary
                      </h4>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-2xl bg-white border border-slate-200 border-b-[3px] border-b-emerald-400 p-2.5 shadow-xs">
                          <p className="text-[10px] text-slate-500 font-bold">
                            Today Dep
                          </p>
                          <p className="text-sm font-extrabold font-mono tabular-nums text-emerald-700 mt-0.5">
                            ₹
                            {trafficMetrics.todayDepositAmt.toLocaleString(
                              'en-IN'
                            )}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white border border-slate-200 border-b-[3px] border-b-rose-400 p-2.5 shadow-xs">
                          <p className="text-[10px] text-slate-500 font-bold">
                            Today Wd
                          </p>
                          <p className="text-sm font-extrabold font-mono tabular-nums text-rose-600 mt-0.5">
                            ₹
                            {trafficMetrics.todayWithdrawalAmt.toLocaleString(
                              'en-IN'
                            )}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white border border-slate-200 border-b-[3px] border-b-sky-400 p-2.5 shadow-xs">
                          <p className="text-[10px] text-slate-500 font-bold">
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
                    <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_22px_-12px_rgba(10,22,40,0.2),inset_0_1px_0_#fff] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-extrabold text-slate-900">
                          Registered Users ({trafficMetrics.totalUsers})
                        </h4>
                        <span className="text-[11px] font-mono font-bold text-slate-500">
                          ₹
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
                          className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-100/70 shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-xs"
                        />
                      </div>

                      {trafficMetrics.filteredUsers.length === 0 ? (
                        <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500">
                          No users found in Firestore yet.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                          {trafficMetrics.filteredUsers.map((u) => (
                            <button
                              key={`${u.source}_${u.id}`}
                              type="button"
                              onClick={() => {
                                setSelectedManageUserId(u.id);
                                setActiveTab('users');
                              }}
                              className={`w-full text-left rounded-2xl border border-b-[3px] p-3 flex items-center justify-between gap-2 shadow-xs cursor-pointer transition-all hover:bg-slate-50 active:translate-y-[1px] ${
                                u.blocked
                                  ? 'border-rose-200 border-b-rose-400 bg-rose-50/60'
                                  : 'border-slate-200 border-b-slate-300/80 bg-white'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-xs font-extrabold text-slate-900 truncate">
                                    {u.displayName}
                                  </p>
                                  {u.blocked && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[8px] font-extrabold uppercase shrink-0">
                                      Blocked
                                    </span>
                                  )}
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase shrink-0 ${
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
                                        ? 'Email'
                                        : 'Google'}
                                  </span>
                                </div>
                                <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                                  {u.id}
                                  {u.email ? ` · ${u.email}` : ''}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-xs font-extrabold font-mono tabular-nums text-slate-900">
                                  ₹{u.balance.toFixed(2)}
                                </p>
                                <p className="text-[10px] text-emerald-700 font-bold">
                                  Control →
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 2.5: FULL USER CONTROL CENTER */}
                {activeTab === 'users' && (
                  <AdminUsersTab
                    users={trafficUsers}
                    isFirebaseAdmin={isFirebaseAdmin}
                    preselectedUserId={selectedManageUserId}
                    onClearPreselected={() => setSelectedManageUserId(null)}
                    onToast={onToast}
                  />
                )}

                {/* TAB 3: PENDING DEPOSITS & WITHDRAWALS */}
                {activeTab === 'payments' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-gradient-to-b from-white to-emerald-50/60 border border-emerald-200/80 border-b-[4px] border-b-emerald-500 rounded-2xl p-3.5 shadow-[0_8px_18px_-10px_rgba(5,150,105,0.28),inset_0_1px_0_#fff]">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
                          <ArrowDownLeft className="w-4 h-4" />
                          <span>Pending Deposits</span>
                        </div>
                        <p className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                          {pendingDeposits.length}
                        </p>
                      </div>
                      <div className="bg-gradient-to-b from-white to-rose-50/60 border border-rose-200/80 border-b-[4px] border-b-rose-500 rounded-2xl p-3.5 shadow-[0_8px_18px_-10px_rgba(225,29,72,0.28),inset_0_1px_0_#fff]">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-700">
                          <ArrowUpRight className="w-4 h-4" />
                          <span>Pending Withdraws</span>
                        </div>
                        <p className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                          {pendingWithdrawals.length}
                        </p>
                      </div>
                    </div>

                    <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_24px_-12px_rgba(10,22,40,0.22),inset_0_1px_0_#fff] space-y-3">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        UPI Deposit Requests ({pendingDeposits.length})
                      </h4>
                      {pendingDeposits.length === 0 ? (
                        <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500">
                          No pending deposits right now.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {pendingDeposits.map((dep) => (
                            <div
                              key={dep.depositId}
                              className="rounded-2xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white p-3.5 space-y-2.5 shadow-[0_6px_14px_-8px_rgba(10,22,40,0.18)]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <PaymentMethodTag method={dep.paymentMethod} showLabel={false} />
                                  <span className="font-mono tabular-nums font-extrabold text-slate-900 text-base truncate">
                                    ₹{dep.amount.toFixed(2)}
                                  </span>
                                </div>
                                <span className="font-mono tabular-nums text-[11px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] shrink-0">
                                  UTR: {dep.utr}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-extrabold text-emerald-800 shrink-0">
                                  {dep.paymentMethod === 'gpay'
                                    ? 'Google Pay'
                                    : dep.paymentMethod === 'phonepe'
                                      ? 'PhonePe'
                                      : dep.paymentMethod === 'paytm'
                                        ? 'Paytm'
                                        : dep.paymentMethod === 'fampay'
                                          ? 'FamApp'
                                          : 'UPI / QR'}
                                </span>
                                <p className="text-slate-500 truncate min-w-0">
                                  {dep.userEmail} · {dep.upiId}
                                </p>
                              </div>
                              <div className="grid grid-cols-2 gap-2.5 pt-0.5">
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
                                  className="min-h-[42px] rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 border-b-[3px] border-emerald-800 hover:brightness-105 text-white text-xs font-extrabold flex items-center justify-center gap-1 shadow-[0_6px_12px_-4px_rgba(5,150,105,0.5)] transition-all active:translate-y-[2px] active:border-b-[1px]"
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
                                  className="min-h-[42px] rounded-xl border border-rose-200 border-b-[3px] border-b-rose-300 bg-gradient-to-b from-white to-rose-50 text-rose-700 hover:from-rose-50 text-xs font-extrabold transition-all active:translate-y-[2px] active:border-b-[1px]"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_24px_-12px_rgba(10,22,40,0.22),inset_0_1px_0_#fff] space-y-3">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        Withdrawal Queue ({pendingWithdrawals.length})
                      </h4>
                      {pendingWithdrawals.length === 0 ? (
                        <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500">
                          No pending withdrawal requests.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {pendingWithdrawals.map((wd) => (
                            <div
                              key={wd.withdrawalId}
                              className="rounded-2xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white p-3.5 space-y-2.5 shadow-[0_6px_14px_-8px_rgba(10,22,40,0.18)]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono tabular-nums font-extrabold text-slate-900 text-base">
                                  ₹{wd.amount.toFixed(2)}
                                </span>
                                <span className="font-mono text-xs font-bold text-slate-700 truncate max-w-[175px] bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200">
                                  {wd.upiId}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2.5">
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
                                  className="min-h-[42px] rounded-xl bg-gradient-to-b from-[#0F2537] to-[#0A1628] border-b-[3px] border-emerald-600 text-white text-xs font-extrabold shadow-[0_6px_12px_-4px_rgba(10,22,40,0.45)] transition-all active:translate-y-[2px] active:border-b-[1px]"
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
                                  className="min-h-[42px] rounded-xl border border-rose-200 border-b-[3px] border-b-rose-300 bg-gradient-to-b from-white to-rose-50 text-rose-700 hover:from-rose-50 text-xs font-extrabold transition-all active:translate-y-[2px] active:border-b-[1px]"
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

                {/* TAB 4: UPI & MERCHANT QR SETTINGS */}
                {activeTab === 'gateway' && (
                  <form onSubmit={handleSaveGateway} className="space-y-4">
                    <section className="rounded-3xl bg-gradient-to-br from-[#07111F] via-[#0F2537] to-[#0A3431] border-b-[4px] border-teal-600 text-white p-4 shadow-[0_12px_24px_-10px_rgba(10,22,40,0.5)] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(16,185,129,0.4)]">
                            <QrCode className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                              Active Deposit Method
                            </p>
                            <h4 className="text-sm font-extrabold">
                              UPI / QR + 12-Digit UTR
                            </h4>
                          </div>
                        </div>
                        <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                          Live
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Players pay via <strong>Google Pay, PhonePe, Paytm, FamApp</strong> or QR scan with a 5:00 timer and submit their <strong>12-digit UTR</strong>.
                      </p>
                    </section>

                    <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_24px_-12px_rgba(10,22,40,0.22),inset_0_1px_0_#fff] space-y-4">
                      <div className="flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-teal-600" />
                        <h4 className="text-sm font-extrabold text-slate-900">
                          UPI ID &amp; Merchant QR Code
                        </h4>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-merchant-name"
                          className="block text-xs font-bold text-slate-700 mb-1.5"
                        >
                          Merchant Display Name
                        </label>
                        <input
                          id="admin-merchant-name"
                          type="text"
                          maxLength={80}
                          value={gwMerchantName}
                          onChange={(e) => setGwMerchantName(e.target.value)}
                          placeholder="e.g. ArkingWin Wallet"
                          className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-100/70 shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-sm font-semibold text-slate-900"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-upi-id"
                          className="block text-xs font-bold text-slate-700 mb-1.5"
                        >
                          Merchant UPI ID
                        </label>
                        <input
                          id="admin-upi-id"
                          type="text"
                          maxLength={100}
                          value={gwUpiId}
                          onChange={(e) => setGwUpiId(e.target.value)}
                          placeholder="e.g. yourname@okaxis"
                          className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-100/70 shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-sm font-mono font-semibold text-slate-900"
                        />
                        {gwUpiId.trim() && !isValidUpiHandle(gwUpiId) && (
                          <p className="mt-1 text-[11px] font-semibold text-rose-600">
                            Enter a valid UPI handle (example: name@ptyes or name@okaxis)
                          </p>
                        )}
                      </div>

                      <div className="rounded-2xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-slate-50/90 p-3 flex items-center gap-3.5">
                        <div className="w-24 h-24 rounded-2xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-[0_6px_14px_-6px_rgba(15,23,42,0.2)]">
                          {gwPreviewQr ? (
                            <img
                              src={gwPreviewQr}
                              alt="Merchant UPI QR Preview"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <QrCode className="w-8 h-8 text-slate-300" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0 space-y-2">
                          <div>
                            <p className="text-xs font-extrabold text-slate-800">
                              {gwCustomQr ? 'Custom QR Uploaded' : 'Auto QR from UPI ID'}
                            </p>
                            <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                              Upload your GPay / PhonePe / Paytm / FamApp QR or keep auto QR.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="min-h-[38px] px-3 rounded-xl bg-gradient-to-b from-[#0F2537] to-[#0A1628] border-b-[3px] border-emerald-600 hover:opacity-95 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all active:translate-y-[1px]">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload QR</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/jpg,image/webp"
                                onChange={handleQrFileChange}
                                className="sr-only"
                              />
                            </label>
                            {gwCustomQr && (
                              <button
                                type="button"
                                onClick={() => setGwCustomQr('')}
                                aria-label="Remove custom QR"
                                className="min-h-[38px] px-2.5 rounded-xl border border-rose-200 border-b-[3px] border-b-rose-300 bg-white hover:bg-rose-50 text-rose-600 text-xs font-extrabold flex items-center gap-1 transition-all active:translate-y-[1px]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Auto</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </section>

                    <button
                      type="submit"
                      disabled={gwSaving}
                      className="w-full min-h-[48px] rounded-2xl bg-gradient-to-b from-emerald-500 to-emerald-600 border-b-[4px] border-emerald-800 hover:brightness-105 disabled:opacity-50 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_18px_-6px_rgba(5,150,105,0.55)] transition-all active:translate-y-[2px] active:border-b-[1px]"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {gwSaving ? 'Saving UPI & QR Settings...' : 'Save UPI & QR Settings'}
                      </span>
                    </button>
                  </form>
                )}

                {/* TAB 5: SETTINGS & SUPPORT */}
                {activeTab === 'settings' && (
                  <div className="space-y-4">
                    <form
                      onSubmit={handleSaveSupport}
                      className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_24px_-12px_rgba(10,22,40,0.22),inset_0_1px_0_#fff] space-y-3.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 border-b-[2px] border-blue-800 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <Headphones className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-extrabold text-slate-900">
                            Customer Support Links
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Shown inside Recharge &amp; Account pages
                          </p>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-sup-telegram"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Telegram Link or @username
                        </label>
                        <input
                          id="admin-sup-telegram"
                          type="text"
                          maxLength={240}
                          value={supTelegram}
                          onChange={(e) => setSupTelegram(e.target.value)}
                          placeholder="e.g. https://t.me/arkingwin or @arkingwin"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-100/70 shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600 text-xs font-medium text-slate-900"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-sup-whatsapp"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          WhatsApp Link or Number
                        </label>
                        <input
                          id="admin-sup-whatsapp"
                          type="text"
                          maxLength={240}
                          value={supWhatsapp}
                          onChange={(e) => setSupWhatsapp(e.target.value)}
                          placeholder="e.g. 9876543210 or https://wa.me/919876543210"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-100/70 shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600 text-xs font-medium text-slate-900"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-sup-email"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Support Email ID
                        </label>
                        <input
                          id="admin-sup-email"
                          type="email"
                          maxLength={120}
                          value={supEmail}
                          onChange={(e) => setSupEmail(e.target.value)}
                          placeholder="e.g. support@arking.in"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-100/70 shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600 text-xs font-medium text-slate-900"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-sup-note"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Short Support Message
                        </label>
                        <input
                          id="admin-sup-note"
                          type="text"
                          maxLength={200}
                          value={supNote}
                          onChange={(e) => setSupNote(e.target.value)}
                          placeholder="e.g. 24×7 Support · Reply within 10 mins"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-100/70 shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600 text-xs font-medium text-slate-900"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={supSaving}
                        className="w-full min-h-[46px] rounded-2xl bg-gradient-to-b from-sky-500 to-blue-600 border-b-[4px] border-blue-800 hover:brightness-105 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-[0_6px_14px_-4px_rgba(14,165,233,0.5)] transition-all active:translate-y-[2px] active:border-b-[1px]"
                      >
                        <Save className="w-4 h-4" />
                        <span>
                          {supSaving ? 'Saving Support Links...' : 'Save Support Links'}
                        </span>
                      </button>
                    </form>

                    {(!uid || uid === SANDBOX_UID) && (
                      <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_24px_-12px_rgba(10,22,40,0.22),inset_0_1px_0_#fff] space-y-3">
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">
                            Admin Custom Credit (₹1+)
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Add any amount (₹1, ₹2, ₹3, ₹4, or more) in Sandbox mode
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={50000}
                            step="1"
                            value={customCreditStr}
                            onChange={(e) => setCustomCreditStr(e.target.value)}
                            placeholder="₹ Amount"
                            className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-100/70 shadow-[inset_0_1px_3px_rgba(15,23,42,0.06)] font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const amt = Math.max(0, Number(customCreditStr) || 0);
                              if (amt < 1) {
                                onToast('warning', 'Enter at least ₹1');
                                return;
                              }
                              await creditSandboxTestFunds(amt);
                              onToast('success', `Added ₹${amt} credit`);
                            }}
                            className="min-h-[44px] px-4 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 border-b-[3px] border-emerald-800 hover:brightness-105 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 shadow-[0_6px_12px_-4px_rgba(5,150,105,0.45)] transition-all active:translate-y-[2px] active:border-b-[1px]"
                          >
                            <PlusCircle className="w-4 h-4" />
                            <span>Add Credit</span>
                          </button>
                        </div>
                      </section>
                    )}

                    <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_24px_-12px_rgba(10,22,40,0.22),inset_0_1px_0_#fff] space-y-4">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">
                          RNG &amp; Service Fee Settings
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Same draw rules apply to Sandbox and live accounts.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-700">
                          Random Engine Mode
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl shadow-[inset_0_2px_4px_rgba(15,23,42,0.08)]">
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
                              className={`min-h-[40px] px-2 rounded-xl text-xs font-extrabold transition-all ${
                                gameSettings.rngMode === opt.id
                                  ? 'bg-white text-slate-900 border-b-[2px] border-slate-300 shadow-sm'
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
                          <span className="font-bold text-slate-700">
                            Disclosed Service Fee
                          </span>
                          <span className="font-mono tabular-nums font-extrabold text-slate-900">
                            {gameSettings.serviceFeePercent}%
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-2">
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
                              className={`min-h-[42px] rounded-xl text-xs font-mono tabular-nums font-extrabold border transition-all active:translate-y-[2px] active:border-b-[1px] ${
                                gameSettings.serviceFeePercent === pct
                                  ? 'bg-gradient-to-b from-[#0F2537] to-[#0A1628] text-white border-slate-800 border-b-[3px] border-b-emerald-500 shadow-[0_6px_12px_-4px_rgba(10,22,40,0.4)] -translate-y-[1px]'
                                  : 'bg-gradient-to-b from-white to-slate-100 text-slate-700 border-slate-200 border-b-[3px] border-b-slate-300'
                              }`}
                            >
                              {pct}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-200/80 text-xs font-semibold text-slate-600 flex items-center justify-between">
                        <span>Color: 2x / 1.5x</span>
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
