import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  SANDBOX_UID,
} from '../config/firebase';
import {
  BetOrder,
  OperationType,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
  WalletTransaction,
} from '../types/game';
import { round2 } from './gameEngine';
import { loadSandboxState, saveSandboxState } from './sandboxStore';
import { AdminTrafficUser, toMillis } from './walletService';
import { ARCADE_GAME_MAP, ArcadeGameSlug, getArcadeSlugFromBetId } from './instantGameCatalog';

export type TrackedGameKey = 'parity' | 'coin_toss' | 'lucky_dice' | ArcadeGameSlug;

export function getTrackedGameLabel(key?: string): string {
  if (key === 'parity') return 'Parity (1 Min)';
  if (key === 'coin_toss') return 'Head / Tail · Coin Toss';
  if (key === 'lucky_dice') return 'Lucky Dice · 7 Up Down';
  if (key && key in ARCADE_GAME_MAP) {
    return ARCADE_GAME_MAP[key as ArcadeGameSlug].title;
  }
  return 'Not opened yet';
}

export function getBetGameLabel(
  mode: string,
  betId?: string
): { label: string; badgeClass: string } {
  if (mode === 'sapre') {
    return { label: 'Coin Toss', badgeClass: 'bg-amber-100 text-amber-900 ring-amber-200' };
  }
  if (mode === 'bcone') {
    return { label: 'Lucky Dice', badgeClass: 'bg-violet-100 text-violet-900 ring-violet-200' };
  }
  if (mode === 'emred') {
    const slug = getArcadeSlugFromBetId(betId);
    if (slug) {
      return {
        label: ARCADE_GAME_MAP[slug].shortTitle,
        badgeClass: 'bg-sky-100 text-sky-900 ring-sky-200',
      };
    }
    return { label: 'Arcade', badgeClass: 'bg-sky-100 text-sky-900 ring-sky-200' };
  }
  return { label: 'Parity', badgeClass: 'bg-emerald-100 text-emerald-900 ring-emerald-200' };
}

// Track last written game per user so switching games ALWAYS updates Firestore immediately
const lastWrittenGameByKey = new Map<string, { game: TrackedGameKey; at: number }>();

export function gameKeyFromMode(mode: string, betId?: string): TrackedGameKey {
  if (mode === 'sapre') return 'coin_toss';
  if (mode === 'bcone') return 'lucky_dice';
  if (mode === 'emred') {
    const slug = getArcadeSlugFromBetId(betId);
    if (slug) return slug;
  }
  return 'parity';
}

export async function recordUserGameOpened(
  uid: string | null,
  memberId10: string | null,
  gameKey: TrackedGameKey,
  force = false
): Promise<void> {
  const actorKey = uid && uid !== SANDBOX_UID ? `u_${uid}` : memberId10 ? `m_${memberId10}` : 'local';
  const now = Date.now();
  const prev = lastWrittenGameByKey.get(actorKey);
  if (!force && prev && prev.game === gameKey && now - prev.at < 1500) {
    return;
  }
  lastWrittenGameByKey.set(actorKey, { game: gameKey, at: now });

  const nowIso = new Date(now).toISOString();

  // Update local sandbox state immediately
  const state = loadSandboxState();
  state.wallet = {
    ...state.wallet,
    lastGameOpened: gameKey,
    lastGameOpenedAt: nowIso,
    lastActiveAt: nowIso,
    updatedAt: nowIso,
  };
  saveSandboxState(state);

  if (!isFirebaseConfigured || !db) return;

  try {
    if (uid && uid !== SANDBOX_UID) {
      await updateDoc(doc(db, 'users', uid), {
        lastGameOpened: gameKey,
        lastGameOpenedAt: nowIso,
        lastActiveAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    } else if (memberId10 && /^[0-9]{10}$/.test(memberId10)) {
      await updateDoc(doc(db, 'memberAccounts', memberId10), {
        lastGameOpened: gameKey,
        lastGameOpenedAt: nowIso,
        lastActiveAt: nowIso,
        updatedAt: nowIso,
      });
    }
  } catch (err) {
    console.warn('Game activity sync warning:', err);
  }
}

/**
 * Mirrors every Parity bet, Coin Toss flip, and Lucky Dice roll for 10-digit Member ID
 * players into Firestore memberAccounts/{userId10}/gameLogs/{betId} so the Admin Panel
 * displays exact game, stake, result, payout, and timestamp in real time.
 */
export async function syncMemberGameLogToFirestore(
  memberId10: string | null | undefined,
  bet: BetOrder
): Promise<void> {
  if (!isFirebaseConfigured || !db || !memberId10 || !/^[0-9]{10}$/.test(memberId10)) {
    return;
  }

  const nowIso = new Date().toISOString();
  const createdAtStr =
    typeof bet.createdAt === 'string' && bet.createdAt.length <= 40
      ? bet.createdAt
      : nowIso;
  const settledAtStr =
    typeof bet.settledAt === 'string' && bet.settledAt.length <= 40
      ? bet.settledAt
      : undefined;

  const payload: Record<string, unknown> = {
    betId: bet.betId,
    userId: memberId10,
    periodId: bet.periodId,
    displayPeriod: bet.displayPeriod,
    mode: bet.mode,
    selectionType: bet.selectionType,
    selectionValue: String(bet.selectionValue).slice(0, 16),
    contractAmount: Number(bet.contractAmount),
    quantity: Math.round(Number(bet.quantity)),
    totalAmount: Number(bet.totalAmount),
    fee: Number(bet.fee),
    deliveryAmount: Number(bet.deliveryAmount),
    status: bet.status,
    payout: Number(bet.payout || 0),
    createdAt: createdAtStr,
  };
  if (typeof bet.winningNumber === 'number') {
    payload.winningNumber = bet.winningNumber;
  }
  if (
    typeof bet.diceDie1 === 'number' &&
    Number.isInteger(bet.diceDie1) &&
    bet.diceDie1 >= 1 &&
    bet.diceDie1 <= 6
  ) {
    payload.diceDie1 = bet.diceDie1;
  }
  if (
    typeof bet.diceDie2 === 'number' &&
    Number.isInteger(bet.diceDie2) &&
    bet.diceDie2 >= 1 &&
    bet.diceDie2 <= 6
  ) {
    payload.diceDie2 = bet.diceDie2;
  }
  if (settledAtStr) {
    payload.settledAt = settledAtStr;
  }

  try {
    await setDoc(doc(db, 'memberAccounts', memberId10, 'gameLogs', bet.betId), payload);
    // Force immediate last-played game update on memberAccounts doc
    await recordUserGameOpened(null, memberId10, gameKeyFromMode(bet.mode, bet.betId), true);
  } catch (err) {
    console.warn('Member gameLog sync warning:', err);
  }
}

export interface AdminUserHistoryData {
  bets: BetOrder[];
  deposits: UpiDeposit[];
  withdrawals: UpiWithdrawal[];
  transactions: WalletTransaction[];
}

function sortDesc<T extends { createdAt?: unknown }>(list: T[]): T[] {
  return [...list].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}

export function subscribeUserHistoryForAdmin(
  userId: string,
  source: AdminTrafficUser['source'],
  isFirebaseAdmin: boolean,
  onData: (data: AdminUserHistoryData) => void
): () => void {
  if (!isFirebaseConfigured || !isFirebaseAdmin || !db) {
    const state = loadSandboxState();
    onData({
      bets: sortDesc(state.bets),
      deposits: sortDesc(state.deposits),
      withdrawals: sortDesc(state.withdrawals),
      transactions: sortDesc(state.transactions),
    });
    return () => {};
  }

  let bets: BetOrder[] = [];
  let deposits: UpiDeposit[] = [];
  let withdrawals: UpiWithdrawal[] = [];
  let transactions: WalletTransaction[] = [];

  const emit = () => {
    onData({ bets, deposits, withdrawals, transactions });
  };

  // Member ID users stream live game play logs from memberAccounts/{userId10}/gameLogs
  // Google/Firebase users stream from top-level bets collection
  const isMemberUser = source !== 'google' && /^[0-9]{10}$/.test(userId);
  const betsQuery = isMemberUser
    ? query(collection(db, 'memberAccounts', userId, 'gameLogs'), limit(150))
    : query(collection(db, 'bets'), where('userId', '==', userId), limit(150));

  const unsubBets = onSnapshot(
    betsQuery,
    (snap) => {
      bets = sortDesc(snap.docs.map((d) => d.data() as BetOrder));
      emit();
    },
    (error) => {
      handleFirestoreError(
        error,
        OperationType.LIST,
        isMemberUser ? `memberAccounts/${userId}/gameLogs` : 'bets'
      );
    }
  );

  const unsubDeps = onSnapshot(
    query(collection(db, 'deposits'), where('userId', '==', userId), limit(100)),
    (snap) => {
      deposits = sortDesc(snap.docs.map((d) => d.data() as UpiDeposit));
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'deposits');
    }
  );

  const unsubWds = onSnapshot(
    query(collection(db, 'withdrawals'), where('userId', '==', userId), limit(100)),
    (snap) => {
      withdrawals = sortDesc(snap.docs.map((d) => d.data() as UpiWithdrawal));
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'withdrawals');
    }
  );

  const unsubTx = onSnapshot(
    query(collection(db, 'transactions'), where('userId', '==', userId), limit(100)),
    (snap) => {
      transactions = sortDesc(snap.docs.map((d) => d.data() as WalletTransaction));
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'transactions');
    }
  );

  return () => {
    unsubBets();
    unsubDeps();
    unsubWds();
    unsubTx();
  };
}

export async function adminAdjustUserWallet(params: {
  target: AdminTrafficUser;
  mode: 'add' | 'deduct' | 'set';
  amount: number;
  note: string;
  isFirebaseAdmin: boolean;
}): Promise<{ newBalance: number; delta: number }> {
  const cleanAmount = round2(params.amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount < 0) {
    throw new Error('Enter a valid amount.');
  }
  if (params.mode !== 'set' && cleanAmount <= 0) {
    throw new Error('Amount must be greater than ₹0.');
  }
  if (cleanAmount > 10000000) {
    throw new Error('Amount exceeds wallet limit.');
  }

  const isMemberDoc = params.target.source !== 'google';
  const safeNote = (params.note || '').trim().slice(0, 120);
  const nowIso = new Date().toISOString();
  const txId = `tx_adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (!isFirebaseConfigured || !params.isFirebaseAdmin || !db) {
    const state = loadSandboxState();
    const prevBal = state.wallet.balance;
    const nextBal =
      params.mode === 'add'
        ? round2(prevBal + cleanAmount)
        : params.mode === 'deduct'
          ? Math.max(0, round2(prevBal - cleanAmount))
          : cleanAmount;
    const delta = round2(nextBal - prevBal);
    state.wallet = {
      ...state.wallet,
      balance: nextBal,
      totalDeposited:
        delta > 0 ? round2(state.wallet.totalDeposited + delta) : state.wallet.totalDeposited,
      updatedAt: nowIso,
    };
    state.transactions = [
      {
        txId,
        userId: state.wallet.uid,
        type: (delta >= 0 ? 'deposit' : 'withdraw') as 'deposit' | 'withdraw',
        amount: delta,
        balanceAfter: nextBal,
        referenceId: 'admin_manual_adjust',
        description:
          safeNote ||
          (delta >= 0
            ? `Admin Credit +₹${Math.abs(delta).toFixed(2)}`
            : `Admin Debit -₹${Math.abs(delta).toFixed(2)}`),
        createdAt: nowIso,
      },
      ...state.transactions,
    ].slice(0, 50);
    saveSandboxState(state);
    return { newBalance: nextBal, delta };
  }

  const colName = isMemberDoc ? 'memberAccounts' : 'users';
  const targetRef = doc(db, colName, params.target.id);
  const txRef = doc(db, 'transactions', txId);

  try {
    return await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(targetRef);
      if (!snap.exists()) {
        throw new Error('User record not found.');
      }
      const data = snap.data() as Partial<UserWallet>;
      const prevBal = Number(data.balance || 0);
      const prevDep = Number(data.totalDeposited || 0);
      const nextBal =
        params.mode === 'add'
          ? round2(prevBal + cleanAmount)
          : params.mode === 'deduct'
            ? Math.max(0, round2(prevBal - cleanAmount))
            : cleanAmount;
      const delta = round2(nextBal - prevBal);
      const nextDep = delta > 0 ? round2(prevDep + delta) : prevDep;

      transaction.update(targetRef, {
        balance: nextBal,
        totalDeposited: nextDep,
        updatedAt: isMemberDoc ? nowIso : serverTimestamp(),
      });

      transaction.set(txRef, {
        txId,
        userId: params.target.id,
        type: delta >= 0 ? 'deposit' : 'withdraw',
        amount: delta,
        balanceAfter: nextBal,
        referenceId: 'admin_manual_adjust',
        description: (
          safeNote ||
          (delta >= 0
            ? `Admin Credit +₹${Math.abs(delta).toFixed(2)}`
            : `Admin Debit -₹${Math.abs(delta).toFixed(2)}`)
        ).slice(0, 200),
        createdAt: serverTimestamp(),
      });

      return { newBalance: nextBal, delta };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${colName}/${params.target.id}`);
  }
}

export async function adminSetUserBlocked(params: {
  target: AdminTrafficUser;
  blocked: boolean;
  reason: string;
  isFirebaseAdmin: boolean;
}): Promise<void> {
  const cleanReason = params.blocked
    ? (params.reason.trim() || 'Account suspended by administrator.').slice(0, 200)
    : '';
  const nowIso = new Date().toISOString();
  const blockedAt = params.blocked ? nowIso : '';

  if (!isFirebaseConfigured || !params.isFirebaseAdmin || !db) {
    const state = loadSandboxState();
    state.wallet = {
      ...state.wallet,
      blocked: params.blocked,
      blockedReason: cleanReason,
      blockedAt,
      updatedAt: nowIso,
    };
    saveSandboxState(state);
    return;
  }

  const isMemberDoc = params.target.source !== 'google';
  const colName = isMemberDoc ? 'memberAccounts' : 'users';
  const path = `${colName}/${params.target.id}`;

  try {
    await updateDoc(doc(db, colName, params.target.id), {
      blocked: params.blocked,
      blockedReason: cleanReason,
      blockedAt,
      updatedAt: isMemberDoc ? nowIso : serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserDisplayName(params: {
  target: AdminTrafficUser;
  displayName: string;
  isFirebaseAdmin: boolean;
}): Promise<void> {
  const cleanName = params.displayName.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Display name cannot be empty.');
  }
  const nowIso = new Date().toISOString();

  if (!isFirebaseConfigured || !params.isFirebaseAdmin || !db) {
    const state = loadSandboxState();
    state.wallet = { ...state.wallet, displayName: cleanName, updatedAt: nowIso };
    saveSandboxState(state);
    return;
  }

  const isMemberDoc = params.target.source !== 'google';
  const colName = isMemberDoc ? 'memberAccounts' : 'users';
  const path = `${colName}/${params.target.id}`;

  try {
    await updateDoc(doc(db, colName, params.target.id), {
      displayName: cleanName,
      updatedAt: isMemberDoc ? nowIso : serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
