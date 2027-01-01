import { useCallback, useEffect, useRef, useState } from 'react';
import { Ban, Headphones, Home, LogIn, LogOut, Settings, Shield, Trophy, User, Wallet } from 'lucide-react';
import { SANDBOX_UID, testFirestoreConnection } from './config/firebase';
import {
  AuthSessionState,
  clearMemberSession,
  loadSavedMemberSession,
  MemberSession,
  refreshMemberSessionFromRemote,
  saveMemberSession,
  signOutUser,
  subscribeAuthState,
} from './services/authService';
import { recordUserGameOpened } from './services/adminUserService';
import { setSandboxScope } from './services/sandboxStore';
import {
  getCurrentPeriodClock,
  getGameSettings,
  PeriodClockState,
  settleFinishedPeriod,
  subscribeGameSettings,
  subscribePeriods,
} from './services/gameEngine';
import {
  approveDepositAtomic,
  creditSandboxCashfreeDeposit,
  getLocalGatewayConfig,
  submitUpiDeposit,
  subscribePaymentGatewayConfig,
  subscribeUserDeposits,
  subscribeUserWithdrawals,
  verifyCashfreeOrder,
} from './services/upiService';
import {
  placeBetAtomic,
  RemoteBlockState,
  settleBetAtomic,
  subscribeMemberRemoteSync,
  subscribeUserBets,
  subscribeUserTransactions,
  subscribeUserWallet,
} from './services/walletService';
import {
  getLocalSupportConfig,
  subscribeCustomerSupportConfig,
} from './services/supportService';
import {
  BetOrder,
  BetSelectionType,
  BottomNavTab,
  CustomerSupportConfig,
  GameMode,
  GamePeriod,
  GameSettings,
  PaymentGatewayConfig,
  ToastKind,
  ToastMessage,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
  WalletTransaction,
} from './types/game';
import { AdminPanel } from './components/AdminPanel';
import { AuthGateView } from './components/AuthGateView';
import { BetSlipModal } from './components/BetSlipModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameBoard } from './components/GameBoard';
import { HomeView } from './components/HomeView';
import { MyAccountView } from './components/MyAccountView';
import { RecordsTable } from './components/RecordsTable';
import { RulesModal } from './components/RulesModal';
import { SettingsPolicyModal } from './components/SettingsPolicyModal';
import { SupportModal } from './components/SupportModal';
import { ToastContainer } from './components/ToastContainer';
import { savePendingCashfreeOrder, UpiModal } from './components/UpiModal';
import { WalletCard } from './components/WalletCard';

const ZERO_WALLET: UserWallet = {
  uid: SANDBOX_UID,
  displayName: 'Guest',
  email: '',
  isAnonymous: true,
  balance: 0,
  totalDeposited: 0,
  totalWithdrawn: 0,
};

function ArkingWinApp() {
  const [navTab, setNavTab] = useState<BottomNavTab>('home');
  const activeMode: GameMode = 'parity';
  const [clock, setClock] = useState<PeriodClockState>(() => getCurrentPeriodClock());

  const [authSession, setAuthSession] = useState<AuthSessionState>({
    authReady: false,
    user: null,
    isAdmin: false,
  });
  const [memberSession, setMemberSession] = useState<MemberSession | null>(() =>
    loadSavedMemberSession()
  );

  const [wallet, setWallet] = useState<UserWallet>(ZERO_WALLET);
  const [memberBlockState, setMemberBlockState] = useState<RemoteBlockState | null>(null);
  const [periods, setPeriods] = useState<GamePeriod[]>([]);
  const [bets, setBets] = useState<BetOrder[]>([]);
  const [deposits, setDeposits] = useState<UpiDeposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<UpiWithdrawal[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);

  const [betSlip, setBetSlip] = useState<{
    open: boolean;
    type: BetSelectionType;
    value: string;
  }>({ open: false, type: 'color', value: 'green' });
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'profile' | 'policy'>('profile');
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [gameSettings, setGameSettings] = useState<GameSettings>(() => getGameSettings());
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>(() =>
    getLocalGatewayConfig()
  );
  const [supportConfig, setSupportConfig] = useState<CustomerSupportConfig>(() =>
    getLocalSupportConfig()
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (kind: ToastKind, title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ id, kind, title, description }, ...prev].slice(0, 4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Boot connectivity check, settings sync, support sync & Auth state listener
  useEffect(() => {
    testFirestoreConnection();
    const unsubSettings = subscribeGameSettings(setGameSettings);
    const unsubSupport = subscribeCustomerSupportConfig(setSupportConfig);
    const unsubAuth = subscribeAuthState(setAuthSession);
    return () => {
      unsubSettings();
      unsubSupport();
      unsubAuth();
    };
  }, []);

  const activeUid = authSession.user?.uid ?? null;
  const isSignedOut = !authSession.user && !memberSession;
  const isSandbox = isSignedOut;

  // Scope local wallet when logged in with a 10-digit Member ID
  useEffect(() => {
    if (authSession.user) {
      clearMemberSession();
      setMemberSession(null);
      setSandboxScope(null);
    } else if (memberSession) {
      saveMemberSession(memberSession);
      setSandboxScope({
        id: memberSession.userId10,
        displayName: memberSession.displayName,
        email: memberSession.email,
        address: memberSession.address,
        city: memberSession.city,
        pincode: memberSession.pincode,
      });
    } else {
      setSandboxScope(null);
    }
  }, [authSession.user, memberSession]);

  // Silently refresh saved Member ID profile details from Firestore once on startup
  const didRefreshMemberRef = useRef(false);
  useEffect(() => {
    if (didRefreshMemberRef.current || !memberSession || authSession.user) return;
    didRefreshMemberRef.current = true;
    void refreshMemberSessionFromRemote(memberSession).then((fresh) => {
      if (fresh) {
        setMemberSession((cur) =>
          cur && cur.userId10 === fresh.userId10 ? fresh : cur
        );
      }
    });
  }, [memberSession, authSession.user]);

  // Force-close Admin drawer whenever active user is not verified admin
  useEffect(() => {
    if (!authSession.isAdmin && adminOpen) {
      setAdminOpen(false);
    }
  }, [authSession.isAdmin, adminOpen]);

  // Wallet, bets, deposits, withdrawals, and ledger subscriptions
  useEffect(() => {
    if (!authSession.authReady) return;
    if (isSignedOut) {
      setWallet(ZERO_WALLET);
      setMemberBlockState(null);
      setBets([]);
      setDeposits([]);
      setWithdrawals([]);
      setTransactions([]);
      setUpiModalOpen(false);
      setNavTab('home');
      return;
    }

    const unsubWallet = subscribeUserWallet(activeUid, setWallet);
    const unsubBets = subscribeUserBets(activeUid, setBets);
    const unsubDeps = subscribeUserDeposits(activeUid, setDeposits);
    const unsubWds = subscribeUserWithdrawals(activeUid, setWithdrawals);
    const unsubTx = subscribeUserTransactions(activeUid, setTransactions);
    const unsubMemberRemote =
      !activeUid && memberSession?.userId10
        ? subscribeMemberRemoteSync(memberSession.userId10, (blockState) => {
            setMemberBlockState(blockState);
          })
        : () => {
            setMemberBlockState(null);
          };

    return () => {
      unsubWallet();
      unsubBets();
      unsubDeps();
      unsubWds();
      unsubTx();
      unsubMemberRemote();
    };
  }, [authSession.authReady, activeUid, isSignedOut, memberSession?.userId10]);

  // Mode-specific period history subscription & Payment Gateway sync
  useEffect(() => {
    if (!authSession.authReady) return;
    const unsubPeriods = subscribePeriods(
      activeMode,
      Boolean(authSession.user),
      setPeriods
    );
    const unsubGateway = subscribePaymentGatewayConfig(
      Boolean(authSession.user),
      setGatewayConfig
    );
    return () => {
      unsubPeriods();
      unsubGateway();
    };
  }, [authSession.authReady, activeMode, authSession.user]);

  // Handle Cashfree return_url redirect (?cf_order_id=...&cf_env=...)
  const handledCfReturnRef = useRef<string | null>(null);
  useEffect(() => {
    if (!authSession.authReady || isSignedOut || typeof window === 'undefined') {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const cfOrderIdParam = params.get('cf_order_id');
    if (!cfOrderIdParam || handledCfReturnRef.current === cfOrderIdParam) {
      return;
    }
    handledCfReturnRef.current = cfOrderIdParam;
    const cfEnvParam =
      params.get('cf_env') === 'production'
        ? 'production'
        : gatewayConfig.cashfreeEnv;

    const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, '', cleanUrl);

    verifyCashfreeOrder({ orderId: cfOrderIdParam, env: cfEnvParam })
      .then(async (verify) => {
        if (!verify.verified) {
          pushToast(
            'warning',
            `Cashfree Order: ${verify.orderStatus}`,
            'Payment was not completed yet.'
          );
          return;
        }
        savePendingCashfreeOrder(null);
        if (verify.alreadyCredited && !verify.newlyCredited) {
          pushToast('info', 'Payment already credited', `Order ${verify.orderId}`);
          return;
        }

        const creditAmount = verify.orderAmount;
        if (!activeUid || activeUid === SANDBOX_UID) {
          await creditSandboxCashfreeDeposit({
            amount: creditAmount,
            orderId: verify.orderId,
            userId: memberSession?.userId10 || SANDBOX_UID,
            userEmail:
              memberSession?.email ||
              `${memberSession?.userId10 || 'player'}@arkingwin.app`,
            bankReference: verify.bankReference || verify.cfOrderId,
          });
          pushToast(
            'success',
            `₹${creditAmount.toFixed(2)} Added via Cashfree`,
            `Order ${verify.orderId}`
          );
          return;
        }

        const digits = (verify.bankReference || verify.cfOrderId || '').replace(
          /\D/g,
          ''
        );
        const numericUtr = (digits + String(Date.now()))
          .slice(-12)
          .padStart(12, '0');
        const created = await submitUpiDeposit({
          uid: activeUid,
          email: authSession.user?.email || wallet.email,
          amount: creditAmount,
          utr: numericUtr,
          upiId: 'cashfree@pg',
        });
        if (authSession.isAdmin) {
          await approveDepositAtomic(created, true);
          pushToast(
            'success',
            `₹${creditAmount.toFixed(2)} Credited`,
            `Cashfree Order ${verify.orderId}`
          );
        } else {
          pushToast(
            'success',
            'Cashfree Payment Verified',
            `Order ${verify.orderId} submitted for wallet credit.`
          );
        }
      })
      .catch((err) => {
        pushToast(
          'error',
          'Cashfree verification failed',
          err instanceof Error ? err.message : undefined
        );
      });
  }, [
    authSession.authReady,
    authSession.isAdmin,
    authSession.user?.email,
    activeUid,
    isSignedOut,
    memberSession?.userId10,
    memberSession?.email,
    wallet.email,
    gatewayConfig.cashfreeEnv,
    pushToast,
  ]);

  // Synchronized countdown timer + automatic round transition & bet settlement
  const prevDisplayPeriodRef = useRef<string>(clock.displayPeriod);
  const betsRef = useRef<BetOrder[]>(bets);
  betsRef.current = bets;
  const periodsRef = useRef<GamePeriod[]>(periods);
  periodsRef.current = periods;

  useEffect(() => {
    const timer = setInterval(() => {
      const nextClock = getCurrentPeriodClock();
      setClock(nextClock);

      if (nextClock.displayPeriod !== prevDisplayPeriodRef.current) {
        const finishedPeriod = prevDisplayPeriodRef.current;
        prevDisplayPeriodRef.current = nextClock.displayPeriod;

        // Settle finished Parity period
        const modesToSettle: GameMode[] = ['parity'];
        const recentNumbers = periodsRef.current
          .slice(0, 3)
          .map((p) => p.winningNumber);

        modesToSettle.forEach(async (mode) => {
          try {
            const settled = await settleFinishedPeriod(
              finishedPeriod,
              mode,
              activeUid,
              authSession.isAdmin,
              recentNumbers
            );
            if (mode === activeMode) {
              setPeriods((prev) => {
                if (prev.some((p) => p.periodId === settled.periodId)) return prev;
                return [settled, ...prev].slice(0, 25);
              });
            }

            // Settle any pending user bets for this period
            const pendingForPeriod = betsRef.current.filter(
              (b) => b.periodId === settled.periodId && b.status === 'pending'
            );
            for (const pendingBet of pendingForPeriod) {
              const res = await settleBetAtomic(
                activeUid,
                pendingBet,
                settled.winningNumber
              );
              if (res.won) {
                pushToast(
                  'success',
                  `You won ₹${res.payout.toFixed(2)}!`,
                  `${mode.toUpperCase()} #${settled.displayPeriod} drew ${settled.winningNumber}.`
                );
              }
            }
          } catch (err) {
            console.error(`Error settling ${mode} #${finishedPeriod}:`, err);
          }
        });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [activeMode, activeUid, authSession.isAdmin, pushToast]);

  const handleOpenRecharge = () => {
    if (isSignedOut) {
      handleSwitchTab('my');
      pushToast('info', 'Login required', 'Please sign in first before making a deposit.');
      return;
    }
    setUpiModalOpen(true);
  };

  const handleOpenBetSlip = (type: BetSelectionType, value: string) => {
    if (isSignedOut) {
      handleSwitchTab('my');
      pushToast('info', 'Login required', 'Sign in with your User ID or Google to play.');
      return;
    }
    if (clock.isLocked) {
      pushToast('warning', 'Betting locked', 'Wait for the next round to open.');
      return;
    }
    setBetSlip({ open: true, type, value });
  };

  const handleConfirmBet = async (contractAmount: number, quantity: number) => {
    try {
      await placeBetAtomic({
        uid: activeUid,
        periodId: clock.periodId(activeMode),
        displayPeriod: clock.displayPeriod,
        mode: activeMode,
        selectionType: betSlip.type,
        selectionValue: betSlip.value,
        contractAmount,
        quantity,
        feePercent: gameSettings.serviceFeePercent,
      });
      pushToast(
        'success',
        'Bet placed',
        `${activeMode.toUpperCase()} #${clock.displayPeriod} · ₹${(
          contractAmount * quantity
        ).toFixed(2)}`
      );
    } catch (err) {
      pushToast(
        'error',
        'Could not place bet',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleReload = () => {
    setClock(getCurrentPeriodClock());
    pushToast('info', 'Wallet & timer synced');
  };

  const handleSwitchTab = (tab: BottomNavTab) => {
    setNavTab(tab);
    if (tab === 'win') {
      void recordUserGameOpened(activeUid, memberSession?.userId10 ?? null, 'parity');
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (!authSession.authReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center px-4">
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-5 text-center shadow-xs">
          <p className="text-sm font-bold text-slate-900">ArkingWin</p>
          <p className="text-xs text-slate-500 mt-1">Loading account...</p>
        </div>
      </div>
    );
  }

  if (isSignedOut) {
    return (
      <>
        <AuthGateView
          onMemberLogin={(session) => {
            saveMemberSession(session);
            setNavTab('home');
            setMemberSession(session);
          }}
          onToast={pushToast}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Enforce Admin Block in real time on both Google Auth and 10-digit Member ID accounts
  const effectiveBlocked =
    !authSession.isAdmin &&
    Boolean(
      memberBlockState
        ? memberBlockState.blocked
        : wallet.blocked
    );
  const effectiveBlockedReason = (
    memberBlockState?.blocked
      ? memberBlockState.blockedReason
      : wallet.blockedReason
  )?.trim();

  if (effectiveBlocked) {
    return (
      <div className="fixed inset-0 z-[60] min-h-screen bg-gradient-to-br from-[#07111F] via-[#0F2537] to-[#2B0F1A] flex items-center justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] border-b-[5px] border-rose-500 space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-rose-500 to-rose-700 text-white flex items-center justify-center shadow-[0_10px_22px_-6px_rgba(225,29,72,0.55)] border-b-[4px] border-rose-900">
            <Ban className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Account Blocked
            </h1>
            <p className="text-[11px] font-semibold text-rose-600 mt-0.5">
              Access suspended by ArkingWin
            </p>
          </div>

          <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-left">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 mb-1">
              Notice
            </p>
            <p className="text-xs font-bold text-slate-900 leading-relaxed whitespace-pre-wrap break-words">
              {effectiveBlockedReason ||
                'Your account has been temporarily blocked. Please contact Customer Support to unlock your account.'}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => setSupportModalOpen(true)}
              className="w-full min-h-[46px] rounded-2xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:brightness-105 text-white text-xs font-extrabold border-b-[4px] border-emerald-800 shadow-[0_8px_18px_-6px_rgba(5,150,105,0.55)] active:translate-y-[2px] active:border-b-[1px] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Headphones className="w-4 h-4" />
              <span>Contact Customer Support</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                setMemberBlockState(null);
                if (authSession.user) {
                  await signOutUser();
                } else {
                  clearMemberSession();
                  setMemberSession(null);
                }
              }}
              className="w-full min-h-[42px] rounded-2xl border border-slate-200 border-b-[3px] border-b-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
        <SupportModal
          isOpen={supportModalOpen}
          supportConfig={supportConfig}
          wallet={wallet}
          deposits={deposits}
          withdrawals={withdrawals}
          gameSettings={gameSettings}
          isAdmin={false}
          onOpenRecharge={() => {}}
          onOpenRules={() => {}}
          onClose={() => setSupportModalOpen(false)}
          onToast={pushToast}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EEF2F6] text-slate-900 pb-24 md:pb-12">
      {/* Top Bar Contract: clean sticky header with live wallet balance */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/75 shadow-[0_1px_12px_-4px_rgba(15,23,42,0.06)]">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => handleSwitchTab('home')}
            className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Arking<span className="text-emerald-600">Win</span>
          </button>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {(['home', 'win', 'my'] as BottomNavTab[]).map((t) => {
              const active = navTab === t;
              const label = t === 'home' ? 'Home' : t === 'win' ? 'Win' : 'My Account';
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleSwitchTab(t)}
                  className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'text-slate-900 font-bold underline decoration-2 underline-offset-8 decoration-emerald-600'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={handleOpenRecharge}
              aria-label="Wallet balance and recharge"
              className="min-h-[36px] max-w-[140px] sm:max-w-[180px] px-2 sm:px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/90 flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 shadow-[0_1px_4px_-2px_rgba(16,185,129,0.3)]"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <div className="text-left leading-none min-w-0">
                <p className="text-[9px] font-bold text-emerald-700/90 uppercase tracking-wide">
                  Wallet
                </p>
                <p className="text-[10px] sm:text-xs font-extrabold font-mono tabular-nums text-slate-900 truncate mt-0.5">
                  ₹{wallet.balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsTab('profile');
                setSettingsOpen(true);
              }}
              aria-label="Open Settings and Policy"
              className="min-h-[36px] px-2 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            {authSession.isAdmin ? (
              <button
                type="button"
                onClick={() => setAdminOpen(true)}
                aria-label="Open Admin Drawer"
                className="min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0A1628] to-[#0A3431] hover:opacity-90 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all shadow-xs"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            ) : memberSession ? (
              <button
                type="button"
                onClick={() => handleSwitchTab('my')}
                className="min-h-[36px] px-2 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-[10px] sm:text-xs font-mono font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                ID: {memberSession.userId10.slice(-4)}
              </button>
            ) : !authSession.user ? (
              <button
                type="button"
                onClick={() => handleSwitchTab('my')}
                className="min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5">
        {/* Inline Mobile Tab Bar (guarantees Home / Win / My switching even in nested mobile iframes) */}
        <div
          role="tablist"
          aria-label="Mobile Section Switcher"
          className="md:hidden grid grid-cols-3 gap-1 p-1.5 mb-4 bg-white rounded-2xl shadow-[0_4px_14px_-6px_rgba(15,23,42,0.1)] ring-1 ring-slate-200/80"
        >
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'win', label: 'Win' },
              { id: 'my', label: 'My' },
            ] as const
          ).map(({ id, label }) => {
            const active = navTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchTab(id)}
                className={`min-h-[40px] rounded-xl text-xs font-extrabold touch-manipulation transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#0A1628] to-[#0A3431] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {navTab === 'home' && (
          <HomeView
            uid={activeUid}
            memberId={memberSession?.userId10 ?? null}
            balance={wallet.balance}
            serviceFeePercent={gameSettings.serviceFeePercent}
            bets={bets}
            clock={clock}
            onPlayMode={() => handleSwitchTab('win')}
            onRecharge={handleOpenRecharge}
            onToast={pushToast}
          />
        )}

        {navTab === 'win' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6 space-y-5">
              <WalletCard
                balance={wallet.balance}
                isSandbox={isSandbox}
                onRecharge={handleOpenRecharge}
                onOpenRules={() => setRulesModalOpen(true)}
                onReload={handleReload}
              />
              <GameBoard
                clock={clock}
                onSelectBet={handleOpenBetSlip}
              />
            </div>

            <div className="lg:col-span-6">
              <RecordsTable
                activeMode={activeMode}
                periods={periods}
                bets={bets}
              />
            </div>
          </div>
        )}

        {navTab === 'my' && (
          <div className="max-w-3xl mx-auto space-y-5">
            <WalletCard
              balance={wallet.balance}
              isSandbox={isSandbox}
              onRecharge={handleOpenRecharge}
              onOpenRules={() => setRulesModalOpen(true)}
              onReload={handleReload}
            />
            <MyAccountView
              user={authSession.user}
              memberSession={memberSession}
              wallet={wallet}
              isAdmin={authSession.isAdmin}
              deposits={deposits}
              withdrawals={withdrawals}
              transactions={transactions}
              onOpenRecharge={handleOpenRecharge}
              onOpenAdmin={() => setAdminOpen(true)}
              onOpenSettings={(tab) => {
                setSettingsTab(tab);
                setSettingsOpen(true);
              }}
              onOpenSupport={() => setSupportModalOpen(true)}
              onMemberLogout={() => {
                clearMemberSession();
                setMemberSession(null);
              }}
              onToast={pushToast}
            />
          </div>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-6px_22px_-8px_rgba(15,23,42,0.12)] pb-safe"
      >
        <div className="grid grid-cols-3 h-15 items-stretch">
          {(
            [
              { id: 'home', label: 'Home', Icon: Home },
              { id: 'win', label: 'Win', Icon: Trophy },
              { id: 'my', label: 'My', Icon: User },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = navTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSwitchTab(id)}
                className={`w-full h-15 min-h-[44px] flex flex-col items-center justify-center touch-manipulation select-none cursor-pointer transition-colors ${
                  active ? 'text-emerald-700 font-extrabold' : 'text-slate-400 font-semibold'
                }`}
              >
                <span
                  className={`px-4 py-1 rounded-xl transition-colors ${
                    active ? 'bg-emerald-50 text-emerald-700' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] leading-tight mt-0.5">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      <BetSlipModal
        isOpen={betSlip.open}
        mode={activeMode}
        displayPeriod={clock.displayPeriod}
        selectionType={betSlip.type}
        selectionValue={betSlip.value}
        availableBalance={wallet.balance}
        serviceFeePercent={gameSettings.serviceFeePercent}
        isLocked={clock.isLocked}
        onClose={() => setBetSlip((prev) => ({ ...prev, open: false }))}
        onConfirmBet={handleConfirmBet}
      />

      <UpiModal
        isOpen={upiModalOpen}
        uid={activeUid}
        memberId={memberSession?.userId10 ?? null}
        displayName={memberSession?.displayName || wallet.displayName}
        email={memberSession?.email || wallet.email}
        deposits={deposits}
        gatewayConfig={gatewayConfig}
        isAdmin={authSession.isAdmin}
        onClose={() => setUpiModalOpen(false)}
        onOpenSupport={() => setSupportModalOpen(true)}
        onToast={pushToast}
      />

      <RulesModal
        isOpen={rulesModalOpen}
        gameSettings={gameSettings}
        onClose={() => setRulesModalOpen(false)}
      />

      <SettingsPolicyModal
        isOpen={settingsOpen}
        initialTab={settingsTab}
        uid={activeUid}
        memberSession={memberSession}
        wallet={wallet}
        onMemberSessionUpdate={(updated) => {
          saveMemberSession(updated);
          setMemberSession(updated);
        }}
        onSignOut={async () => {
          setSettingsOpen(false);
          if (authSession.user) {
            await signOutUser();
          } else {
            clearMemberSession();
            setMemberSession(null);
          }
        }}
        onClose={() => setSettingsOpen(false)}
        onToast={pushToast}
      />

      <SupportModal
        isOpen={supportModalOpen}
        supportConfig={supportConfig}
        wallet={wallet}
        deposits={deposits}
        withdrawals={withdrawals}
        gameSettings={gameSettings}
        isAdmin={authSession.isAdmin}
        onOpenRecharge={handleOpenRecharge}
        onOpenRules={() => setRulesModalOpen(true)}
        onClose={() => setSupportModalOpen(false)}
        onToast={pushToast}
      />

      {authSession.isAdmin && (
        <AdminPanel
          isOpen={adminOpen}
          uid={activeUid}
          isFirebaseAdmin={authSession.isAdmin}
          activeMode={activeMode}
          currentDisplayPeriod={clock.displayPeriod}
          gameSettings={gameSettings}
          gatewayConfig={gatewayConfig}
          supportConfig={supportConfig}
          onClose={() => setAdminOpen(false)}
          onToast={pushToast}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ArkingWinApp />
    </ErrorBoundary>
  );
}
