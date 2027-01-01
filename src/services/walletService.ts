import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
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
  BetSelectionType,
  GameMode,
  OperationType,
  UserWallet,
  WalletTransaction,
} from '../types/game';
import { calculatePayout, round2 } from './gameEngine';
import {
  loadSandboxState,
  SandboxState,
  saveSandboxState,
  subscribeSandboxState,
} from './sandboxStore';

export interface AdminTrafficUser {
  id: string;
  displayName: string;
  email: string;
  source: 'one_click' | 'email' | 'google';
  balance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  address?: string;
  city?: string;
  pincode?: string;
  blocked?: boolean;
  blockedReason?: string;
  blockedAt?: string;
  lastGameOpened?: string;
  lastGameOpenedAt?: string;
  createdAtMs: number;
  lastActiveAtMs: number;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function sortDescByCreatedAt<T extends { createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = toMillis(a.createdAt);
    const tb = toMillis(b.createdAt);
    return tb - ta;
  });
}

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') return new Date(ts).getTime() || 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function subscribeUserWallet(
  uid: string | null,
  onData: (wallet: UserWallet) => void
): () => void {
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    return subscribeSandboxState((state) => onData(state.wallet));
  }

  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as UserWallet);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeUserBets(
  uid: string | null,
  onData: (bets: BetOrder[]) => void
): () => void {
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    return subscribeSandboxState((state) => onData(state.bets));
  }

  const path = 'bets';
  const q = query(collection(db, path), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const bets = snap.docs.map((d) => d.data() as BetOrder);
      onData(sortDescByCreatedAt(bets));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePeriodBetsForAdmin(
  periodId: string,
  isFirebaseAdmin: boolean,
  onData: (bets: BetOrder[]) => void
): () => void {
  if (!isFirebaseConfigured || !isFirebaseAdmin || !db) {
    return subscribeSandboxState((state) =>
      onData(state.bets.filter((b) => b.periodId === periodId))
    );
  }

  const path = 'bets';
  const q = query(
    collection(db, path),
    where('periodId', '==', periodId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const bets = snap.docs.map((d) => d.data() as BetOrder);
      onData(sortDescByCreatedAt(bets));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserTransactions(
  uid: string | null,
  onData: (txs: WalletTransaction[]) => void
): () => void {
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    return subscribeSandboxState((state) => onData(state.transactions));
  }

  const path = 'transactions';
  const q = query(collection(db, path), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const txs = snap.docs.map((d) => d.data() as WalletTransaction);
      onData(sortDescByCreatedAt(txs));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export interface PlaceBetParams {
  uid: string | null;
  periodId: string;
  displayPeriod: string;
  mode: GameMode;
  selectionType: BetSelectionType;
  selectionValue: string;
  contractAmount: number;
  quantity: number;
  feePercent?: number;
}

export async function placeBetAtomic(params: PlaceBetParams): Promise<BetOrder> {
  const totalAmount = round2(params.contractAmount * params.quantity);
  const feeRate = Math.min(5, Math.max(0, params.feePercent ?? 2)) / 100;
  const fee = round2(totalAmount * feeRate);
  const deliveryAmount = round2(totalAmount - fee);
  const betId = generateId('bet');
  const txId = generateId('tx_bet');

  if (totalAmount < 10) {
    throw new Error('Minimum bet amount is ₹10.');
  }

  // Sandbox Mode
  if (!isFirebaseConfigured || !params.uid || params.uid === SANDBOX_UID || !db) {
    const state = loadSandboxState();
    if (state.wallet.balance < totalAmount) {
      throw new Error('Insufficient wallet balance. Please recharge.');
    }

    const newBalance = round2(state.wallet.balance - totalAmount);
    const nowIso = new Date().toISOString();

    const bet: BetOrder = {
      betId,
      userId: state.wallet.uid || SANDBOX_UID,
      periodId: params.periodId,
      displayPeriod: params.displayPeriod,
      mode: params.mode,
      selectionType: params.selectionType,
      selectionValue: params.selectionValue,
      contractAmount: params.contractAmount,
      quantity: params.quantity,
      totalAmount,
      fee,
      deliveryAmount,
      status: 'pending',
      payout: 0,
      createdAt: nowIso,
    };

    const tx: WalletTransaction = {
      txId,
      userId: state.wallet.uid || SANDBOX_UID,
      type: 'bet',
      amount: -totalAmount,
      balanceAfter: newBalance,
      referenceId: betId,
      description: `${params.mode.toUpperCase()} #${params.displayPeriod} (${params.selectionValue})`,
      createdAt: nowIso,
    };

    state.wallet = {
      ...state.wallet,
      balance: newBalance,
      updatedAt: nowIso,
    };
    state.bets = [bet, ...state.bets];
    state.transactions = [tx, ...state.transactions].slice(0, 50);
    saveSandboxState(state);

    if (state.wallet.uid && /^[0-9]{10}$/.test(state.wallet.uid)) {
      const memberUid = state.wallet.uid;
      void import('./adminUserService').then((m) => m.syncMemberGameLogToFirestore(memberUid, bet));
    }
    return bet;
  }

  // Firebase Atomic Transaction
  const uid = params.uid;
  const userRef = doc(db, 'users', uid);
  const betRef = doc(db, 'bets', betId);
  const txRef = doc(db, 'transactions', txId);

  try {
    const createdBet = await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('Wallet profile not found.');
      }
      const userData = userSnap.data() as UserWallet;
      if (userData.blocked) {
        throw new Error(userData.blockedReason || 'Your account has been temporarily blocked.');
      }
      if (userData.balance < totalAmount) {
        throw new Error('Insufficient wallet balance. Please recharge.');
      }

      const newBalance = round2(userData.balance - totalAmount);
      const betDoc: BetOrder = {
        betId,
        userId: uid,
        periodId: params.periodId,
        displayPeriod: params.displayPeriod,
        mode: params.mode,
        selectionType: params.selectionType,
        selectionValue: params.selectionValue,
        contractAmount: params.contractAmount,
        quantity: params.quantity,
        totalAmount,
        fee,
        deliveryAmount,
        status: 'pending',
        payout: 0,
        createdAt: serverTimestamp(),
      };

      const txDoc: WalletTransaction = {
        txId,
        userId: uid,
        type: 'bet',
        amount: -totalAmount,
        balanceAfter: newBalance,
        referenceId: betId,
        description: `${params.mode.toUpperCase()} #${params.displayPeriod} (${params.selectionValue})`,
        createdAt: serverTimestamp(),
      };

      transaction.update(userRef, {
        balance: newBalance,
        updatedAt: serverTimestamp(),
      });
      transaction.set(betRef, betDoc);
      transaction.set(txRef, txDoc);

      return betDoc;
    });

    void import('./adminUserService').then((m) =>
      m.recordUserGameOpened(uid, null, m.gameKeyFromMode(params.mode), true)
    );
    return createdBet;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient wallet') ||
        error.message.toLowerCase().includes('blocked'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `bets/${betId}`);
  }
}

export async function settleBetAtomic(
  uid: string | null,
  bet: BetOrder,
  winningNumber: number
): Promise<{ won: boolean; payout: number }> {
  const payout = calculatePayout(
    bet.selectionType,
    bet.selectionValue,
    bet.deliveryAmount,
    winningNumber
  );
  const won = payout > 0;

  // Sandbox Mode
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    const state = loadSandboxState();
    const targetIdx = state.bets.findIndex((b) => b.betId === bet.betId);
    if (targetIdx === -1 || state.bets[targetIdx].status !== 'pending') {
      return { won: false, payout: 0 };
    }

    const nowIso = new Date().toISOString();
    state.bets[targetIdx] = {
      ...state.bets[targetIdx],
      status: won ? 'won' : 'lost',
      payout,
      winningNumber,
      settledAt: nowIso,
    };

    if (won) {
      const newBalance = round2(state.wallet.balance + payout);
      state.wallet = {
        ...state.wallet,
        balance: newBalance,
        updatedAt: nowIso,
      };
      state.transactions = [
        {
          txId: `win_${bet.betId}`,
          userId: SANDBOX_UID,
          type: 'win' as const,
          amount: payout,
          balanceAfter: newBalance,
          referenceId: bet.betId,
          description: `Win ${bet.mode.toUpperCase()} #${bet.displayPeriod}`,
          createdAt: nowIso,
        },
        ...state.transactions,
      ].slice(0, 50);
    }

    saveSandboxState(state);
    if (state.wallet.uid && /^[0-9]{10}$/.test(state.wallet.uid)) {
      const memberUid = state.wallet.uid;
      const settledBet = state.bets[targetIdx];
      void import('./adminUserService').then((m) =>
        m.syncMemberGameLogToFirestore(memberUid, settledBet)
      );
    }
    return { won, payout };
  }

  // Firebase Atomic Settlement
  const userRef = doc(db, 'users', uid);
  const betRef = doc(db, 'bets', bet.betId);
  const txRef = doc(db, 'transactions', `win_${bet.betId}`);

  try {
    return await runTransaction(db, async (transaction) => {
      const betSnap = await transaction.get(betRef);
      if (!betSnap.exists()) return { won: false, payout: 0 };
      const freshBet = betSnap.data() as BetOrder;
      if (freshBet.status !== 'pending') {
        return { won: false, payout: 0 };
      }

      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) return { won: false, payout: 0 };
      const userData = userSnap.data() as UserWallet;

      transaction.update(betRef, {
        status: won ? 'won' : 'lost',
        payout,
        winningNumber,
        settledAt: serverTimestamp(),
      });

      if (won) {
        const newBalance = round2(userData.balance + payout);
        transaction.update(userRef, {
          balance: newBalance,
          lastWinBetId: bet.betId,
          updatedAt: serverTimestamp(),
        });
        transaction.set(txRef, {
          txId: `win_${bet.betId}`,
          userId: uid,
          type: 'win',
          amount: payout,
          balanceAfter: newBalance,
          referenceId: bet.betId,
          description: `Win ${bet.mode.toUpperCase()} #${bet.displayPeriod}`,
          createdAt: serverTimestamp(),
        });
      }

      return { won, payout };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bets/${bet.betId}`);
  }
}

export async function creditSandboxTestFunds(amount: number): Promise<void> {
  const state = loadSandboxState();
  const nowIso = new Date().toISOString();
  const newBalance = round2(state.wallet.balance + amount);
  state.wallet = {
    ...state.wallet,
    balance: newBalance,
    totalDeposited: round2(state.wallet.totalDeposited + amount),
    updatedAt: nowIso,
  };
  state.transactions = [
    {
      txId: generateId('tx_admin'),
      userId: SANDBOX_UID,
      type: 'deposit' as const,
      amount,
      balanceAfter: newBalance,
      referenceId: 'admin_test_credit',
      description: 'Admin sandbox test credit',
      createdAt: nowIso,
    },
    ...state.transactions,
  ].slice(0, 50);
  saveSandboxState(state);
}

export interface RemoteBlockState {
  blocked: boolean;
  blockedReason: string;
  blockedAt: string;
}

export function subscribeMemberRemoteSync(
  userId10: string,
  onBlockState?: (state: RemoteBlockState) => void
): () => void {
  if (!isFirebaseConfigured || !db || !/^[0-9]{10}$/.test(userId10)) {
    return () => {};
  }

  return onSnapshot(
    doc(db, 'memberAccounts', userId10),
    (snap) => {
      if (!snap.exists()) return;
      const remote = snap.data() as {
        balance?: number;
        totalDeposited?: number;
        totalWithdrawn?: number;
        displayName?: string;
        address?: string;
        city?: string;
        pincode?: string;
        blocked?: boolean;
        blockedReason?: string;
        blockedAt?: string;
      };

      const isBlocked = Boolean(remote.blocked);
      const blockedReason = String(remote.blockedReason || '');
      const blockedAt = String(remote.blockedAt || '');

      // Always notify React immediately so Block/Unblock locks/unlocks screen in real time
      if (onBlockState) {
        onBlockState({ blocked: isBlocked, blockedReason, blockedAt });
      }

      const remoteDeposited = Number(remote.totalDeposited || 0);
      const state = loadSandboxState() as SandboxState & {
        syncedRemoteDeposited?: number;
      };

      const prevSynced = Number(state.syncedRemoteDeposited || 0);
      const blockChanged =
        Boolean(state.wallet.blocked) !== isBlocked ||
        (state.wallet.blockedReason || '') !== blockedReason;
      const nameChanged =
        Boolean(remote.displayName) && remote.displayName !== state.wallet.displayName;
      const uidNeedsFix = state.wallet.uid !== userId10;

      if (remoteDeposited > prevSynced || blockChanged || nameChanged || uidNeedsFix) {
        const nowIso = new Date().toISOString();
        let nextBalance = state.wallet.balance;
        let nextTotalDep = state.wallet.totalDeposited;
        if (remoteDeposited > prevSynced) {
          const delta = round2(remoteDeposited - prevSynced);
          nextBalance = round2(state.wallet.balance + delta);
          nextTotalDep = round2(state.wallet.totalDeposited + delta);
          state.transactions = [
            {
              txId: `sync_dep_${Date.now()}`,
              userId: userId10,
              type: 'deposit' as const,
              amount: delta,
              balanceAfter: nextBalance,
              referenceId: 'admin_approved',
              description: 'Approved UPI Deposit',
              createdAt: nowIso,
            },
            ...state.transactions,
          ].slice(0, 50);
          state.syncedRemoteDeposited = remoteDeposited;
        }
        state.wallet = {
          ...state.wallet,
          uid: userId10,
          isAnonymous: false,
          balance: nextBalance,
          totalDeposited: nextTotalDep,
          displayName: remote.displayName || state.wallet.displayName,
          address: remote.address ?? state.wallet.address,
          city: remote.city ?? state.wallet.city,
          pincode: remote.pincode ?? state.wallet.pincode,
          blocked: isBlocked,
          blockedReason,
          blockedAt,
          updatedAt: nowIso,
        };
        saveSandboxState(state);
      }
    },
    (err) => {
      console.warn('Member remote sync listener warning:', err);
    }
  );
}

export function subscribeAdminTrafficUsers(
  isFirebaseAdmin: boolean,
  onData: (users: AdminTrafficUser[]) => void
): () => void {
  if (!isFirebaseConfigured || !isFirebaseAdmin || !db) {
    onData([]);
    return () => {};
  }

  let memberList: AdminTrafficUser[] = [];
  let googleList: AdminTrafficUser[] = [];

  const emit = () => {
    const merged = [...memberList, ...googleList].sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
    onData(merged);
  };

  const unsubMembers = onSnapshot(
    query(collection(db, 'memberAccounts'), limit(300)),
    (snap) => {
      memberList = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const createdMs = toMillis(raw.createdAt);
        const lastActiveMs = toMillis(raw.lastActiveAt) || createdMs;
        return {
          id: String(raw.userId10 || d.id),
          displayName: String(raw.displayName || 'Player'),
          email: String(raw.email || ''),
          source:
            raw.signupMethod === 'email' || (typeof raw.email === 'string' && raw.email.length > 0)
              ? 'email'
              : 'one_click',
          balance: Number(raw.balance || 0),
          totalDeposited: Number(raw.totalDeposited || 0),
          totalWithdrawn: Number(raw.totalWithdrawn || 0),
          address: String(raw.address || ''),
          city: String(raw.city || ''),
          pincode: String(raw.pincode || ''),
          blocked: Boolean(raw.blocked),
          blockedReason: String(raw.blockedReason || ''),
          blockedAt: String(raw.blockedAt || ''),
          lastGameOpened: String(raw.lastGameOpened || ''),
          lastGameOpenedAt: String(raw.lastGameOpenedAt || ''),
          createdAtMs: createdMs,
          lastActiveAtMs: lastActiveMs,
        };
      });
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'memberAccounts');
    }
  );

  const unsubUsers = onSnapshot(
    query(collection(db, 'users'), limit(300)),
    (snap) => {
      googleList = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const createdMs = toMillis(raw.createdAt);
        const updatedMs = toMillis(raw.lastActiveAt) || toMillis(raw.updatedAt) || createdMs;
        return {
          id: String(raw.uid || d.id),
          displayName: String(raw.displayName || 'Google User'),
          email: String(raw.email || ''),
          source: 'google' as const,
          balance: Number(raw.balance || 0),
          totalDeposited: Number(raw.totalDeposited || 0),
          totalWithdrawn: Number(raw.totalWithdrawn || 0),
          address: String(raw.address || ''),
          city: String(raw.city || ''),
          pincode: String(raw.pincode || ''),
          blocked: Boolean(raw.blocked),
          blockedReason: String(raw.blockedReason || ''),
          blockedAt: String(raw.blockedAt || ''),
          lastGameOpened: String(raw.lastGameOpened || ''),
          lastGameOpenedAt: String(raw.lastGameOpenedAt || ''),
          createdAtMs: createdMs,
          lastActiveAtMs: updatedMs,
        };
      });
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  );

  return () => {
    unsubMembers();
    unsubUsers();
  };
}
