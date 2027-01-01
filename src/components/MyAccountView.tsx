import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  AtSign,
  ChevronRight,
  FileText,
  Headphones,
  History,
  LogOut,
  MapPin,
  Settings,
  Shield,
  ShieldCheck,
  Trophy,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { ADMIN_EMAIL } from '../config/firebase';
import {
  MemberSession,
  signInWithGoogle,
  signOutUser,
} from '../services/authService';
import {
  MAX_WITHDRAWAL,
  MIN_WITHDRAWAL,
  requestUpiWithdrawal,
} from '../services/upiService';
import {
  ToastKind,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
  WalletTransaction,
} from '../types/game';

interface MyAccountViewProps {
  user: User | null;
  memberSession: MemberSession | null;
  wallet: UserWallet;
  isAdmin: boolean;
  deposits: UpiDeposit[];
  withdrawals: UpiWithdrawal[];
  transactions: WalletTransaction[];
  onOpenRecharge: () => void;
  onOpenAdmin: () => void;
  onOpenSettings: (tab: 'profile' | 'policy') => void;
  onOpenSupport: () => void;
  onMemberLogout: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

export function MyAccountView({
  user,
  memberSession,
  wallet,
  isAdmin,
  deposits,
  withdrawals,
  transactions,
  onOpenRecharge,
  onOpenSettings,
  onOpenSupport,
  onMemberLogout,
  onToast,
}: MyAccountViewProps) {
  const [withdrawAmount, setWithdrawAmount] = useState('200');
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [wdBusy, setWdBusy] = useState(false);

  const [historyTab, setHistoryTab] = useState<
    'ledger' | 'deposits' | 'withdrawals'
  >('ledger');

  const displayName = memberSession?.displayName || wallet.displayName;
  const initials = (displayName || 'AW')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const savedAddress = [
    memberSession?.address ?? wallet.address,
    memberSession?.city ?? wallet.city,
    memberSession?.pincode ?? wallet.pincode,
  ]
    .filter((v) => Boolean(v && v.trim()))
    .join(', ');

  const isAdminCandidateEmail =
    !isAdmin &&
    Boolean(
      memberSession?.email &&
        memberSession.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
    );

  const handleVerifyAdminGoogle = async () => {
    try {
      await signInWithGoogle();
      onToast('success', 'Admin Verified', 'Google admin session active.');
    } catch (err) {
      onToast(
        'error',
        'Google Verification failed',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleSignOut = async () => {
    if (user) {
      await signOutUser();
    }
    if (memberSession) {
      onMemberLogout();
    }
    onToast('info', 'Signed out');
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wdBusy) return;
    const amt = Number(withdrawAmount) || 0;
    setWdBusy(true);
    try {
      await requestUpiWithdrawal({
        uid: user?.uid ?? null,
        email: memberSession?.email || wallet.email,
        amount: amt,
        upiId: withdrawUpi,
      });
      onToast(
        'success',
        'Withdrawal requested',
        `₹${amt.toFixed(2)} deducted and queued for ${withdrawUpi}.`
      );
      setWithdrawUpi('');
    } catch (err) {
      onToast(
        'error',
        'Withdrawal failed',
        err instanceof Error ? err.message : 'Check UPI ID and balance.'
      );
    } finally {
      setWdBusy(false);
    }
  };

  const parsedWithdrawAmount = Number(withdrawAmount) || 0;

  return (
    <div className="space-y-5">
      {/* Profile & Account Controls Card */}
      <section className="bg-white rounded-3xl overflow-hidden shadow-[0_6px_22px_-10px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/80">
        <div className="p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0A1628] to-[#0A3431] text-emerald-300 text-sm font-extrabold flex items-center justify-center shrink-0 shadow-xs">
              {initials || <UserCheck className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold text-slate-900 truncate">
                {displayName}
              </p>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {memberSession ? (
                  <>
                    ID{' '}
                    <span className="font-mono font-bold text-slate-800">
                      {memberSession.userId10}
                    </span>
                    {memberSession.email ? ` · ${memberSession.email}` : ''}
                  </>
                ) : (
                  <>
                    {user?.email || wallet.email}
                    {isAdmin ? ' · Admin' : ''}
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdminCandidateEmail && (
              <button
                type="button"
                onClick={handleVerifyAdminGoogle}
                className="min-h-[38px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-800 flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Verify</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign Out"
              className="min-h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {savedAddress && (
          <div className="mx-5 mb-3 rounded-2xl bg-slate-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-600">
            <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{savedAddress}</span>
          </div>
        )}

        {/* Clean Action Rows — Zero Text Wrapping */}
        <div className="border-t border-slate-100 grid grid-cols-2 divide-x divide-slate-100">
          <button
            type="button"
            onClick={() => onOpenSettings('profile')}
            className="min-h-[50px] px-4 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            <Settings className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Profile Settings</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSettings('policy')}
            className="min-h-[50px] px-4 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            <FileText className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Terms &amp; Policy</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSupport}
          className="w-full min-h-[52px] px-5 border-t border-slate-100 hover:bg-emerald-50/40 flex items-center justify-between gap-3 transition-colors"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4" />
            </span>
            <span className="text-left min-w-0">
              <span className="block text-xs font-extrabold text-slate-900 whitespace-nowrap">
                Customer Support
              </span>
              <span className="block text-[11px] text-slate-500 truncate">
                AI Assistant · Telegram, WhatsApp &amp; Email
              </span>
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </section>

      {/* UPI Withdrawal Card */}
      <section className="bg-white rounded-3xl overflow-hidden shadow-[0_6px_22px_-10px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/80">
        {/* Card Header — Untruncated & Airy */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ArrowUpFromLine className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 whitespace-nowrap">
                UPI Withdrawal
              </h2>
              <p className="text-xs text-slate-500 truncate">
                ₹{MIN_WITHDRAWAL} – ₹{MAX_WITHDRAWAL.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenRecharge}
            className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors shadow-xs"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Recharge</span>
          </button>
        </div>

        {/* Light Tinted Withdrawable Bar (No Duplicate Dark Box) */}
        <div className="px-5 py-3.5 bg-emerald-50/60 border-b border-emerald-100/80 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
              <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Withdrawable Balance</span>
            </div>
            <p className="mt-0.5 text-xl font-extrabold font-mono tabular-nums text-slate-900 truncate">
              ₹{wallet.balance.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
          </div>
          <button
            type="button"
            disabled={wallet.balance < MIN_WITHDRAWAL}
            onClick={() =>
              setWithdrawAmount(
                String(Math.min(MAX_WITHDRAWAL, Math.floor(wallet.balance)))
              )
            }
            className="min-h-[36px] px-3.5 rounded-xl bg-white hover:bg-emerald-100/60 disabled:opacity-40 text-emerald-800 border border-emerald-200 text-xs font-extrabold tracking-wide shrink-0 transition-colors"
          >
            MAX
          </button>
        </div>

        <form onSubmit={handleWithdraw} className="p-5 space-y-4">
          {/* Quick Amount Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="wd-amount-input"
                className="text-xs font-bold text-slate-700"
              >
                Withdrawal Amount
              </label>
              <span className="text-[11px] text-slate-400 font-medium">
                Zero gateway fee
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[100, 300, 500, 1000, 5000].map((preset) => {
                const active = parsedWithdrawAmount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWithdrawAmount(String(preset))}
                    className={`min-h-[40px] rounded-xl text-xs font-mono font-bold tabular-nums transition-all ${
                      active
                        ? 'bg-[#0F2537] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    ₹{preset}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-extrabold text-slate-400 pointer-events-none">
                ₹
              </span>
              <input
                id="wd-amount-input"
                type="number"
                required
                min={MIN_WITHDRAWAL}
                max={MAX_WITHDRAWAL}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="100"
                className="w-full min-h-[48px] pl-8 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-base font-extrabold font-mono tabular-nums text-slate-900"
              />
            </div>
          </div>

          {/* UPI ID Input + Quick Handle Suffixes */}
          <div className="space-y-2">
            <label
              htmlFor="wd-upi-input"
              className="block text-xs font-bold text-slate-700"
            >
              Destination UPI ID
            </label>
            <div className="relative">
              <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="wd-upi-input"
                type="text"
                required
                value={withdrawUpi}
                onChange={(e) => setWithdrawUpi(e.target.value)}
                placeholder="yourname@okaxis or phone@ybl"
                className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-sm font-medium text-slate-900"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['@okaxis', '@ybl', '@paytm', '@ibl'].map((suffix) => (
                <button
                  key={suffix}
                  type="button"
                  onClick={() => {
                    const base = withdrawUpi.split('@')[0].trim();
                    setWithdrawUpi(`${base || 'user'}${suffix}`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-mono font-bold text-slate-700 transition-colors"
                >
                  {suffix}
                </button>
              ))}
            </div>
          </div>

          {/* Clean Hairline Summary */}
          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span>You Receive</span>
              <span className="font-mono font-extrabold tabular-nums text-slate-900 text-sm">
                ₹{parsedWithdrawAmount.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-500">
              <span>Transfer Fee</span>
              <span className="font-mono font-bold text-emerald-700">₹0.00</span>
            </div>
          </div>

          {/* Refined Obsidian-Teal Primary CTA */}
          <button
            type="submit"
            disabled={
              wdBusy ||
              wallet.balance < MIN_WITHDRAWAL ||
              parsedWithdrawAmount < MIN_WITHDRAWAL ||
              parsedWithdrawAmount > wallet.balance
            }
            className="w-full min-h-[50px] px-4 rounded-2xl bg-gradient-to-r from-[#0A1628] to-[#0A3431] hover:opacity-95 active:scale-[0.99] disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            <ArrowUpFromLine className="w-4 h-4" />
            <span>
              {wdBusy
                ? 'Submitting Payout...'
                : wallet.balance < MIN_WITHDRAWAL
                  ? `Minimum ₹${MIN_WITHDRAWAL} Required`
                  : parsedWithdrawAmount > wallet.balance
                    ? 'Insufficient Balance'
                    : `Withdraw ₹${parsedWithdrawAmount.toLocaleString('en-IN')} to UPI`}
            </span>
          </button>

          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Verified UPI payout · Instant balance hold</span>
          </p>
        </form>
      </section>

      {/* History Tabs: Ledger / Deposits / Withdrawals */}
      <section className="bg-white rounded-3xl overflow-hidden shadow-[0_6px_22px_-10px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/80">
        <div className="grid grid-cols-3 border-b border-slate-100 bg-slate-50/80 p-1.5 gap-1">
          {(['ledger', 'deposits', 'withdrawals'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setHistoryTab(t)}
              className={`min-h-[42px] px-2 rounded-xl text-xs font-bold capitalize whitespace-nowrap transition-all ${
                historyTab === t
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {t === 'ledger' ? 'Ledger' : t}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
          {historyTab === 'ledger' &&
            (transactions.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <History className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                No wallet transactions recorded yet.
              </div>
            ) : (
              transactions.map((tx) => {
                const positive = tx.amount >= 0;
                const isWin = tx.type === 'win';
                const isDeposit = tx.type === 'deposit' || tx.type === 'refund';
                return (
                  <div
                    key={tx.txId}
                    className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isWin
                            ? 'bg-amber-50 text-amber-600'
                            : isDeposit
                              ? 'bg-emerald-50 text-emerald-600'
                              : 'bg-rose-50 text-rose-600'
                        }`}
                      >
                        {isWin ? (
                          <Trophy className="w-4 h-4" />
                        ) : positive ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 capitalize truncate">
                          {tx.description || tx.type}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                          Bal ₹{tx.balanceAfter.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-extrabold font-mono tabular-nums shrink-0 ${
                        positive ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {positive ? '+' : ''}₹{tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                );
              })
            ))}

          {historyTab === 'deposits' &&
            (deposits.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No UPI deposit requests yet.
              </div>
            ) : (
              deposits.map((dep) => (
                <div
                  key={dep.depositId}
                  className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <ArrowDownLeft className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 font-mono tabular-nums truncate">
                        ₹{dep.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                        UTR {dep.utr}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold capitalize shrink-0 ${
                      dep.status === 'approved'
                        ? 'text-emerald-700'
                        : dep.status === 'rejected'
                          ? 'text-rose-600'
                          : 'text-amber-700'
                    }`}
                  >
                    {dep.status}
                  </span>
                </div>
              ))
            ))}

          {historyTab === 'withdrawals' &&
            (withdrawals.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No withdrawal requests yet.
              </div>
            ) : (
              withdrawals.map((wd) => (
                <div
                  key={wd.withdrawalId}
                  className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                      <ArrowUpRight className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 font-mono tabular-nums truncate">
                        ₹{wd.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                        {wd.upiId}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold capitalize shrink-0 ${
                      wd.status === 'paid'
                        ? 'text-emerald-700'
                        : wd.status === 'rejected'
                          ? 'text-rose-600'
                          : 'text-amber-700'
                    }`}
                  >
                    {wd.status}
                  </span>
                </div>
              ))
            ))}
        </div>
      </section>
    </div>
  );
}
