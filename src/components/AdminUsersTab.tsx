import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Clock3,
  Coins,
  Dices,
  Gamepad2,
  History,
  Mail,
  MapPin,
  Minus,
  Plus,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  adminAdjustUserWallet,
  AdminUserHistoryData,
  adminSetUserBlocked,
  adminUpdateUserDisplayName,
  getBetGameLabel,
  getTrackedGameLabel,
  subscribeUserHistoryForAdmin,
} from '../services/adminUserService';
import { AdminTrafficUser, toMillis } from '../services/walletService';
import { colorToCoinSide, numberToCoinSide } from '../services/coinTossService';
import { colorToDiceChoice } from '../services/luckyDiceService';
import { ToastKind } from '../types/game';
import { PaymentMethodTag } from './PaymentMethodIcon';

interface AdminUsersTabProps {
  users: AdminTrafficUser[];
  isFirebaseAdmin: boolean;
  preselectedUserId: string | null;
  onClearPreselected: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

type HistorySubTab = 'bets' | 'deposits' | 'withdrawals' | 'ledger';
type UserFilter = 'all' | 'active' | 'blocked';
type AdjustMode = 'add' | 'deduct' | 'set';

function formatDateTime(value: unknown): string {
  const ms = toMillis(value);
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

export function AdminUsersTab({
  users,
  isFirebaseAdmin,
  preselectedUserId,
  onClearPreselected,
  onToast,
}: AdminUsersTabProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    preselectedUserId
  );

  // Detail state
  const [history, setHistory] = useState<AdminUserHistoryData>({
    bets: [],
    deposits: [],
    withdrawals: [],
    transactions: [],
  });
  const [historyTab, setHistoryTab] = useState<HistorySubTab>('bets');
  const [blockReason, setBlockReason] = useState('');
  const [adjustMode, setAdjustMode] = useState<AdjustMode>('add');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [editName, setEditName] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedUserId) {
      setSelectedUserId(preselectedUserId);
      onClearPreselected();
    }
  }, [preselectedUserId, onClearPreselected]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) || null,
    [users, selectedUserId]
  );

  useEffect(() => {
    if (!selectedUser) return;
    setEditName(selectedUser.displayName);
    setBlockReason(selectedUser.blockedReason || '');
    return subscribeUserHistoryForAdmin(
      selectedUser.id,
      selectedUser.source,
      isFirebaseAdmin,
      setHistory
    );
  }, [selectedUser?.id, selectedUser?.source, isFirebaseAdmin]);

  const summaryCounts = useMemo(() => {
    let blocked = 0;
    let active = 0;
    for (const u of users) {
      if (u.blocked) blocked++;
      else active++;
    }
    return { total: users.length, active, blocked };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'active' && u.blocked) return false;
      if (filter === 'blocked' && !u.blocked) return false;
      if (!q) return true;
      return (
        u.id.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [users, search, filter]);

  const betStats = useMemo(() => {
    let totalBetAmt = 0;
    let totalWonAmt = 0;
    let wonCount = 0;
    let lostCount = 0;
    const byGame = {
      parity: { count: 0, amount: 0 },
      coin: { count: 0, amount: 0 },
      dice: { count: 0, amount: 0 },
      arcade: { count: 0, amount: 0 },
    };
    for (const b of history.bets) {
      totalBetAmt += b.totalAmount || 0;
      if (b.status === 'won') {
        totalWonAmt += b.payout || 0;
        wonCount++;
      } else if (b.status === 'lost') {
        lostCount++;
      }
      if (b.mode === 'sapre') {
        byGame.coin.count++;
        byGame.coin.amount += b.totalAmount || 0;
      } else if (b.mode === 'bcone') {
        byGame.dice.count++;
        byGame.dice.amount += b.totalAmount || 0;
      } else if (b.mode === 'emred') {
        byGame.arcade.count++;
        byGame.arcade.amount += b.totalAmount || 0;
      } else {
        byGame.parity.count++;
        byGame.parity.amount += b.totalAmount || 0;
      }
    }
    return {
      totalBetAmt,
      totalWonAmt,
      netPL: totalWonAmt - totalBetAmt,
      wonCount,
      lostCount,
      byGame,
    };
  }, [history.bets]);

  const handleToggleBlock = async () => {
    if (!selectedUser) return;
    const nextBlocked = !selectedUser.blocked;
    setBusyAction('block');
    try {
      await adminSetUserBlocked({
        target: selectedUser,
        blocked: nextBlocked,
        reason: blockReason,
        isFirebaseAdmin,
      });
      onToast(
        nextBlocked ? 'warning' : 'success',
        nextBlocked ? 'User Blocked' : 'User Unblocked',
        nextBlocked
          ? `Message sent to ${selectedUser.displayName}'s screen.`
          : `${selectedUser.displayName} can access their account again.`
      );
    } catch (err) {
      onToast(
        'error',
        'Status update failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveBlockMessage = async () => {
    if (!selectedUser || !selectedUser.blocked) return;
    setBusyAction('block_msg');
    try {
      await adminSetUserBlocked({
        target: selectedUser,
        blocked: true,
        reason: blockReason,
        isFirebaseAdmin,
      });
      onToast(
        'success',
        'Block Message Updated',
        'User screen will update in real time.'
      );
    } catch (err) {
      onToast(
        'error',
        'Could not update message',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdjustWallet = async () => {
    if (!selectedUser) return;
    const amountNum = Number(adjustAmount);
    if (!Number.isFinite(amountNum) || amountNum < 0) {
      onToast('error', 'Enter a valid ₹ amount');
      return;
    }
    setBusyAction('wallet');
    try {
      const res = await adminAdjustUserWallet({
        target: selectedUser,
        mode: adjustMode,
        amount: amountNum,
        note: adjustNote,
        isFirebaseAdmin,
      });
      setAdjustAmount('');
      setAdjustNote('');
      onToast(
        'success',
        'Wallet Updated',
        `New balance: ₹${res.newBalance.toFixed(2)} (${res.delta >= 0 ? '+' : ''}₹${res.delta.toFixed(2)})`
      );
    } catch (err) {
      onToast(
        'error',
        'Wallet update failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveName = async () => {
    if (!selectedUser) return;
    setBusyAction('name');
    try {
      await adminUpdateUserDisplayName({
        target: selectedUser,
        displayName: editName,
        isFirebaseAdmin,
      });
      onToast('success', 'Name Updated', editName.trim());
    } catch (err) {
      onToast(
        'error',
        'Could not update name',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyAction(null);
    }
  };

  // --- FULL USER INSPECTOR VIEW ---
  if (selectedUser) {
    const isBlocked = Boolean(selectedUser.blocked);
    return (
      <div className="space-y-4">
        {/* Back Header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedUserId(null)}
            className="min-h-[38px] px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 border-b-[3px] border-b-slate-300 text-xs font-extrabold text-slate-800 flex items-center gap-1.5 shadow-xs active:translate-y-[1px] active:border-b-[1px] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Users</span>
          </button>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-extrabold ring-1 shadow-xs ${
              isBlocked
                ? 'bg-rose-100 text-rose-800 ring-rose-300'
                : 'bg-emerald-100 text-emerald-800 ring-emerald-300'
            }`}
          >
            {isBlocked ? (
              <Ban className="w-3.5 h-3.5" />
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
            <span>{isBlocked ? 'BLOCKED' : 'ACTIVE'}</span>
          </span>
        </div>

        {/* User Identity + Live Game Activity Card */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#07111F] via-[#0F2537] to-[#0A3431] border-b-[4px] border-emerald-700 text-white p-4 shadow-[0_12px_26px_-10px_rgba(10,22,40,0.52)] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-base font-extrabold truncate">
                  {selectedUser.displayName}
                </h4>
                <span className="px-2 py-0.5 rounded-lg bg-white/15 text-[10px] font-extrabold uppercase tracking-wide">
                  {selectedUser.source === 'one_click'
                    ? '1-Click'
                    : selectedUser.source === 'email'
                      ? 'Email'
                      : 'Google'}
                </span>
              </div>
              <p className="text-[11px] font-mono text-emerald-300 mt-0.5 truncate">
                ID: {selectedUser.id}
              </p>
              {selectedUser.email && (
                <p className="text-[11px] text-slate-300 truncate flex items-center gap-1 mt-0.5">
                  <Mail className="w-3 h-3 shrink-0" />
                  <span className="truncate">{selectedUser.email}</span>
                </p>
              )}
            </div>

            <div className="text-right shrink-0">
              <p className="text-[10px] text-slate-300 font-semibold">Live Balance</p>
              <p className="text-xl font-extrabold font-mono tabular-nums text-emerald-300">
                ₹{selectedUser.balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          {/* Last Game Opened & Last Active */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/12 text-[11px]">
            <div className="rounded-xl bg-white/10 px-2.5 py-2">
              <p className="text-[10px] text-slate-300 font-semibold flex items-center gap-1">
                <Gamepad2 className="w-3 h-3 text-amber-300" />
                <span>Last Opened Game</span>
              </p>
              <p className="font-extrabold text-white mt-0.5 truncate">
                {getTrackedGameLabel(selectedUser.lastGameOpened)}
              </p>
              {selectedUser.lastGameOpenedAt && (
                <p className="text-[10px] text-emerald-200/80 font-mono mt-0.5">
                  {formatDateTime(selectedUser.lastGameOpenedAt)}
                </p>
              )}
            </div>

            <div className="rounded-xl bg-white/10 px-2.5 py-2">
              <p className="text-[10px] text-slate-300 font-semibold flex items-center gap-1">
                <Clock3 className="w-3 h-3 text-sky-300" />
                <span>Last Active</span>
              </p>
              <p className="font-extrabold text-white mt-0.5 font-mono">
                {formatDateTime(selectedUser.lastActiveAtMs)}
              </p>
              <p className="text-[10px] text-slate-300/80 mt-0.5 truncate">
                Joined: {formatDateTime(selectedUser.createdAtMs)}
              </p>
            </div>
          </div>

          {/* Games Played Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center text-[10px]">
            <div className="rounded-xl bg-emerald-500/18 ring-1 ring-emerald-400/30 p-2">
              <p className="font-bold text-emerald-200 flex items-center justify-center gap-1">
                <Trophy className="w-3 h-3" />
                <span>Parity</span>
              </p>
              <p className="font-extrabold font-mono text-white text-xs mt-0.5">
                {betStats.byGame.parity.count} bets
              </p>
              <p className="text-emerald-200/80 font-mono">
                ₹{betStats.byGame.parity.amount.toFixed(0)}
              </p>
            </div>
            <div className="rounded-xl bg-amber-500/18 ring-1 ring-amber-400/30 p-2">
              <p className="font-bold text-amber-200 flex items-center justify-center gap-1">
                <Coins className="w-3 h-3" />
                <span>Coin Toss</span>
              </p>
              <p className="font-extrabold font-mono text-white text-xs mt-0.5">
                {betStats.byGame.coin.count} flips
              </p>
              <p className="text-amber-200/80 font-mono">
                ₹{betStats.byGame.coin.amount.toFixed(0)}
              </p>
            </div>
            <div className="rounded-xl bg-violet-500/18 ring-1 ring-violet-400/30 p-2">
              <p className="font-bold text-violet-200 flex items-center justify-center gap-1">
                <Dices className="w-3 h-3" />
                <span>Lucky Dice</span>
              </p>
              <p className="font-extrabold font-mono text-white text-xs mt-0.5">
                {betStats.byGame.dice.count} rolls
              </p>
              <p className="text-violet-200/80 font-mono">
                ₹{betStats.byGame.dice.amount.toFixed(0)}
              </p>
            </div>
            <div className="rounded-xl bg-sky-500/18 ring-1 ring-sky-400/30 p-2">
              <p className="font-bold text-sky-200 flex items-center justify-center gap-1">
                <Gamepad2 className="w-3 h-3" />
                <span>Arcade (10)</span>
              </p>
              <p className="font-extrabold font-mono text-white text-xs mt-0.5">
                {betStats.byGame.arcade.count} plays
              </p>
              <p className="text-sky-200/80 font-mono">
                ₹{betStats.byGame.arcade.amount.toFixed(0)}
              </p>
            </div>
          </div>
        </section>

        {/* Block / Unblock Account Control */}
        <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_22px_-12px_rgba(10,22,40,0.2)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isBlocked ? (
                <ShieldAlert className="w-4 h-4 text-rose-600" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              )}
              <h4 className="text-sm font-extrabold text-slate-900">
                Account Access (Block / Unblock)
              </h4>
            </div>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-extrabold ${
                isBlocked ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                  isBlocked ? 'bg-rose-600' : 'bg-emerald-500'
                }`}
              />
              LIVE
            </span>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-600 block">
              Message shown on user&apos;s blocked screen
            </label>
            <textarea
              rows={2}
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              maxLength={200}
              placeholder="Write message to show user (e.g. Contact Customer Support to verify your account)"
              className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 text-xs resize-none"
            />
          </div>

          {isBlocked && (
            <button
              type="button"
              disabled={busyAction === 'block_msg'}
              onClick={handleSaveBlockMessage}
              className="w-full min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold border-b-[3px] border-amber-700 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {busyAction === 'block_msg' ? 'Saving Message...' : 'Update Message Live'}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={busyAction === 'block'}
            onClick={handleToggleBlock}
            className={`w-full min-h-[46px] rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 border-b-[4px] active:translate-y-[2px] active:border-b-[1px] transition-all cursor-pointer disabled:opacity-60 ${
              isBlocked
                ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border-b-emerald-800 shadow-[0_8px_16px_-6px_rgba(5,150,105,0.5)]'
                : 'bg-gradient-to-b from-rose-500 to-rose-700 text-white border-b-rose-950 shadow-[0_8px_16px_-6px_rgba(225,29,72,0.5)]'
            }`}
          >
            {isBlocked ? (
              <>
                <UserCheck className="w-4 h-4" />
                <span>{busyAction === 'block' ? 'Unblocking...' : 'Unblock User Account'}</span>
              </>
            ) : (
              <>
                <Ban className="w-4 h-4" />
                <span>{busyAction === 'block' ? 'Blocking...' : 'Block User Account'}</span>
              </>
            )}
          </button>
        </section>

        {/* Wallet Access & Direct Balance Control */}
        <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_22px_-12px_rgba(10,22,40,0.2)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-600" />
              <span>Wallet Control</span>
            </h4>
            <span className="text-[11px] font-mono font-bold text-slate-500">
              {betStats.wonCount}W / {betStats.lostCount}L
            </span>
          </div>

          {/* Mini KPIs */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 p-2">
              <p className="text-[10px] font-bold text-emerald-800">Deposited</p>
              <p className="text-xs font-extrabold font-mono text-emerald-950 mt-0.5">
                ₹{selectedUser.totalDeposited.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 border border-rose-200/80 p-2">
              <p className="text-[10px] font-bold text-rose-800">Withdrawn</p>
              <p className="text-xs font-extrabold font-mono text-rose-950 mt-0.5">
                ₹{selectedUser.totalWithdrawn.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-100 border border-slate-200 p-2">
              <p className="text-[10px] font-bold text-slate-600">Net P/L</p>
              <p
                className={`text-xs font-extrabold font-mono mt-0.5 ${
                  betStats.netPL >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {betStats.netPL >= 0 ? '+' : ''}₹{betStats.netPL.toFixed(0)}
              </p>
            </div>
          </div>

          {/* Add / Deduct / Set */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            {(
              [
                { id: 'add' as AdjustMode, label: 'Add (+₹)', Icon: Plus },
                { id: 'deduct' as AdjustMode, label: 'Cut (-₹)', Icon: Minus },
                { id: 'set' as AdjustMode, label: 'Set (=₹)', Icon: Wallet },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = adjustMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAdjustMode(id)}
                  className={`min-h-[36px] rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={adjustAmount}
              onChange={(e) => setAdjustAmount(e.target.value)}
              placeholder="Amount (₹1+)"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-xs font-mono font-bold"
            />
            <input
              type="text"
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              maxLength={120}
              placeholder="Note (optional)"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-xs"
            />
          </div>

          <button
            type="button"
            disabled={busyAction === 'wallet' || !adjustAmount}
            onClick={handleAdjustWallet}
            className="w-full min-h-[44px] rounded-2xl bg-gradient-to-b from-[#0F2537] to-[#0A1628] text-white border-b-[4px] border-b-emerald-600 text-xs font-extrabold shadow-sm active:translate-y-[2px] active:border-b-[1px] transition-all cursor-pointer disabled:opacity-50"
          >
            {busyAction === 'wallet'
              ? 'Updating Wallet...'
              : adjustMode === 'add'
                ? 'Add Balance to User Wallet'
                : adjustMode === 'deduct'
                  ? 'Deduct Balance from User Wallet'
                  : 'Set Exact Wallet Balance'}
          </button>
        </section>

        {/* Account Info & Edit Name */}
        <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_22px_-12px_rgba(10,22,40,0.2)] space-y-2.5">
          <h4 className="text-sm font-extrabold text-slate-900">Account Details</h4>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={80}
              placeholder="Display Name"
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-xs font-bold"
            />
            <button
              type="button"
              disabled={busyAction === 'name' || !editName.trim()}
              onClick={handleSaveName}
              className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </div>
          {(selectedUser.address || selectedUser.city || selectedUser.pincode) && (
            <p className="text-[11px] text-slate-600 flex items-start gap-1.5 pt-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>
                {[selectedUser.address, selectedUser.city, selectedUser.pincode]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </p>
          )}
        </section>

        {/* Full History Tabs: Bets / Deposits / Withdrawals / Ledger */}
        <section className="bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 rounded-3xl p-4 shadow-[0_10px_22px_-12px_rgba(10,22,40,0.2)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <History className="w-4 h-4 text-sky-600" />
              <span>Complete User History</span>
            </h4>
          </div>

          <div className="grid grid-cols-4 gap-1 bg-slate-200/70 p-1 rounded-xl text-[10px] font-extrabold">
            {(
              [
                { id: 'bets' as HistorySubTab, label: `Bets (${history.bets.length})` },
                { id: 'deposits' as HistorySubTab, label: `Dep (${history.deposits.length})` },
                { id: 'withdrawals' as HistorySubTab, label: `Wd (${history.withdrawals.length})` },
                { id: 'ledger' as HistorySubTab, label: `Log (${history.transactions.length})` },
              ] as const
            ).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setHistoryTab(id)}
                className={`min-h-[34px] px-1 rounded-lg transition-all cursor-pointer truncate ${
                  historyTab === id
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pr-0.5">
            {historyTab === 'bets' &&
              (history.bets.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Is user ne abhi tak koi bet nahi khela.
                </p>
              ) : (
                history.bets.map((b) => {
                  const gameMeta = getBetGameLabel(b.mode, b.betId);
                  const won = b.status === 'won';
                  const lost = b.status === 'lost';
                  let pickLabel = b.selectionValue.toUpperCase();
                  let resultLabel = '';
                  if (b.mode === 'sapre') {
                    pickLabel = colorToCoinSide(b.selectionValue).toUpperCase();
                    if (typeof b.winningNumber === 'number') {
                      resultLabel = `→ ${numberToCoinSide(b.winningNumber).toUpperCase()}`;
                    }
                  } else if (b.mode === 'bcone') {
                    const pick = colorToDiceChoice(b.selectionValue);
                    pickLabel = pick === 'down' ? 'CHHOTA (2–6)' : pick === 'seven' ? 'LUCKY 7' : 'BADA (8–12)';
                    if (
                      typeof b.diceDie1 === 'number' &&
                      typeof b.diceDie2 === 'number'
                    ) {
                      resultLabel = `→ ${b.diceDie1}+${b.diceDie2}=${b.diceDie1 + b.diceDie2}`;
                    }
                  } else if (b.mode === 'emred') {
                    pickLabel = b.selectionValue.replace(':', ' ').toUpperCase();
                  } else if (typeof b.winningNumber === 'number') {
                    resultLabel = `→ #${b.winningNumber}`;
                  }
                  return (
                    <div
                      key={b.betId}
                      className="rounded-2xl border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold ring-1 ${gameMeta.badgeClass}`}
                          >
                            {gameMeta.label}
                          </span>
                          <span className="font-mono font-bold text-slate-700 uppercase">
                            {pickLabel}
                          </span>
                          {resultLabel && (
                            <span className="font-mono font-extrabold text-slate-900">
                              {resultLabel}
                            </span>
                          )}
                          <span className="text-slate-500 font-mono">
                            ₹{b.totalAmount.toFixed(0)}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-1">
                          {formatDateTime(b.createdAt)} · #{b.displayPeriod}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold ${
                            won
                              ? 'text-emerald-700'
                              : lost
                                ? 'text-rose-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {won ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : lost ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <Clock3 className="w-3 h-3" />
                          )}
                          <span>{b.status.toUpperCase()}</span>
                        </span>
                        <p
                          className={`font-mono font-extrabold text-xs ${
                            won ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {won ? `+₹${b.payout.toFixed(2)}` : '₹0.00'}
                        </p>
                      </div>
                    </div>
                  );
                })
              ))}

            {historyTab === 'deposits' &&
              (history.deposits.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Koi deposit history nahi hai.
                </p>
              ) : (
                history.deposits.map((d) => (
                  <div
                    key={d.depositId}
                    className="rounded-2xl border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PaymentMethodTag method={d.paymentMethod} showLabel={false} />
                      <div className="min-w-0">
                        <p className="font-mono font-extrabold text-slate-900">
                          ₹{d.amount.toFixed(2)}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono truncate">
                          UTR: {d.utr} · {formatDateTime(d.createdAt)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[9px] font-extrabold uppercase shrink-0 ${
                        d.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : d.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>
                ))
              ))}

            {historyTab === 'withdrawals' &&
              (history.withdrawals.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Koi withdrawal history nahi hai.
                </p>
              ) : (
                history.withdrawals.map((w) => (
                  <div
                    key={w.withdrawalId}
                    className="rounded-2xl border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-extrabold text-slate-900">
                        ₹{w.amount.toFixed(2)}
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono truncate">
                        {w.upiId} · {formatDateTime(w.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[9px] font-extrabold uppercase shrink-0 ${
                        w.status === 'paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : w.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {w.status}
                    </span>
                  </div>
                ))
              ))}

            {historyTab === 'ledger' &&
              (history.transactions.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Koi wallet transaction nahi hai.
                </p>
              ) : (
                history.transactions.map((tx) => {
                  const pos = tx.amount >= 0;
                  return (
                    <div
                      key={tx.txId}
                      className="rounded-2xl border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            pos
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {pos ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 truncate">
                            {tx.description}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            Bal ₹{tx.balanceAfter.toFixed(2)} · {formatDateTime(tx.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-mono font-extrabold text-xs shrink-0 ${
                          pos ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {pos ? '+' : ''}₹{tx.amount.toFixed(2)}
                      </span>
                    </div>
                  );
                })
              ))}
          </div>
        </section>
      </div>
    );
  }

  // --- USERS DIRECTORY VIEW ---
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#07111F] via-[#0F2537] to-[#0A3431] border-b-[4px] border-sky-500 text-white p-4 shadow-[0_12px_24px_-10px_rgba(10,22,40,0.5)]">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
              Full User Control Center
            </p>
            <h4 className="text-sm font-extrabold mt-0.5 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-300" />
              <span>Manage Users, Wallet &amp; Access</span>
            </h4>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-white/15 text-[11px] font-mono font-extrabold shrink-0">
            {summaryCounts.total}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[10px]">
          <div className="rounded-xl bg-white/10 py-2">
            <p className="text-slate-300 font-bold">Total</p>
            <p className="text-sm font-extrabold font-mono text-white">
              {summaryCounts.total}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-500/20 ring-1 ring-emerald-400/30 py-2">
            <p className="text-emerald-200 font-bold">Active</p>
            <p className="text-sm font-extrabold font-mono text-emerald-300">
              {summaryCounts.active}
            </p>
          </div>
          <div className="rounded-xl bg-rose-500/20 ring-1 ring-rose-400/30 py-2">
            <p className="text-rose-200 font-bold">Blocked</p>
            <p className="text-sm font-extrabold font-mono text-rose-300">
              {summaryCounts.blocked}
            </p>
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user by name, ID, or email..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-2xl border border-slate-200 bg-white shadow-xs focus:outline-none focus:ring-2 focus:ring-sky-500 text-xs font-medium"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5 bg-slate-200/75 p-1 rounded-xl text-[11px] font-extrabold">
          {(
            [
              { id: 'all' as UserFilter, label: `All (${summaryCounts.total})` },
              { id: 'active' as UserFilter, label: `Active (${summaryCounts.active})` },
              { id: 'blocked' as UserFilter, label: `Blocked (${summaryCounts.blocked})` },
            ] as const
          ).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[34px] rounded-lg transition-all cursor-pointer ${
                filter === id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* User Cards */}
      {filteredUsers.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500">
          No matching users found.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredUsers.map((u) => {
            const isBlocked = Boolean(u.blocked);
            return (
              <button
                key={`${u.source}_${u.id}`}
                type="button"
                onClick={() => setSelectedUserId(u.id)}
                className={`w-full text-left rounded-2xl p-3.5 border border-b-[4px] transition-all shadow-[0_6px_14px_-8px_rgba(10,22,40,0.2)] active:translate-y-[2px] active:border-b-[1px] cursor-pointer ${
                  isBlocked
                    ? 'bg-rose-50/75 border-rose-200 border-b-rose-400'
                    : 'bg-white hover:bg-slate-50/80 border-slate-200 border-b-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-extrabold text-slate-900 truncate">
                        {u.displayName}
                      </p>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase shrink-0 ${
                          isBlocked
                            ? 'bg-rose-600 text-white'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isBlocked ? 'BLOCKED' : 'ACTIVE'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[9px] font-extrabold uppercase shrink-0">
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
                    <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1 truncate">
                      <Gamepad2 className="w-3 h-3 text-sky-600 shrink-0" />
                      <span className="truncate">
                        {u.lastGameOpened
                          ? `${getTrackedGameLabel(u.lastGameOpened)} · ${formatDateTime(u.lastGameOpenedAt)}`
                          : `Last active: ${formatDateTime(u.lastActiveAtMs)}`}
                      </span>
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-extrabold font-mono tabular-nums text-slate-900">
                      ₹{u.balance.toFixed(2)}
                    </p>
                    <p className="text-[10px] font-bold text-emerald-700 mt-0.5">
                      Manage →
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
