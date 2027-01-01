import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  SANDBOX_UID,
} from '../config/firebase';
import {
  BetOrder,
  GamePeriod,
  OperationType,
  UserWallet,
  WalletTransaction,
} from '../types/game';
import { round2 } from './gameEngine';
import { loadSandboxState, saveSandboxState } from './sandboxStore';
import { recordUserGameOpened, syncMemberGameLogToFirestore } from './adminUserService';
import { ARCADE_GAME_MAP, ArcadeGameSlug } from './instantGameCatalog';
import { GameSoundKind, playRichSound } from './soundService';

export const ARCADE_MODE = 'emred' as const;
export const MIN_ARCADE_BET = 10;
export const MAX_ARCADE_BET = 50000;
export const MAX_ARCADE_MULTIPLIER = 9.0;

export function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
    const buf = new Uint32Array(1);
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < limit) {
        return buf[0] % maxExclusive;
      }
    }
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function cryptoRandomFloat(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 4294967296;
  }
  return Math.random();
}

export function calculateArcadeFee(amount: number, feePercent: number): {
  totalAmount: number;
  fee: number;
  deliveryAmount: number;
} {
  const totalAmount = Math.max(0, round2(amount));
  const feeRate = Math.min(5, Math.max(0, feePercent)) / 100;
  const fee = round2(totalAmount * feeRate);
  const deliveryAmount = round2(totalAmount - fee);
  return { totalAmount, fee, deliveryAmount };
}

export function calculateCappedPayout(
  totalAmount: number,
  deliveryAmount: number,
  multiplier: number,
  isRefund = false,
  maxMultiplier = MAX_ARCADE_MULTIPLIER
): number {
  if (multiplier <= 0) return 0;
  if (isRefund) return round2(totalAmount);
  const effectiveCap = Math.max(MAX_ARCADE_MULTIPLIER, maxMultiplier);
  const raw = round2(deliveryAmount * Math.min(effectiveCap, multiplier));
  // Strict cap matches firestore.rules (9x for standard games, higher for live_aviator)
  return Math.min(raw, round2(totalAmount * effectiveCap), 100000000);
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function playGameTone(kind: GameSoundKind): void {
  playRichSound(kind);
}

export interface PendingArcadeBet {
  bet: BetOrder;
  balanceAfterDebit: number;
  isFirebase: boolean;
  uid: string;
}

/**
 * Step 1 (Atomic Stake Debit) for both single-tap and multi-step arcade games (Crash / Mines).
 */
export async function debitArcadeStake(params: {
  uid: string | null;
  slug: ArcadeGameSlug;
  selectionValue: string;
  amount: number;
  feePercent: number;
  description: string;
}): Promise<PendingArcadeBet> {
  const { totalAmount, fee, deliveryAmount } = calculateArcadeFee(
    params.amount,
    params.feePercent
  );
  if (!Number.isFinite(totalAmount) || totalAmount < MIN_ARCADE_BET) {
    throw new Error(`Minimum amount is ₹${MIN_ARCADE_BET}.`);
  }
  if (totalAmount > MAX_ARCADE_BET) {
    throw new Error(`Maximum amount is ₹${MAX_ARCADE_BET.toLocaleString('en-IN')}.`);
  }
  if (deliveryAmount <= 0) {
    throw new Error('Invalid bet amount.');
  }

  const safeSelection = String(params.selectionValue || params.slug)
    .replace(/[^a-zA-Z0-9_:.+-]/g, '')
    .slice(0, 16) || params.slug;

  const randSuffix = Math.random().toString(36).slice(2, 8);
  const displayPeriod = `0${String(Date.now())}`;
  const periodId = `${displayPeriod}_${params.slug}_${randSuffix}`;
  const betId = `${params.slug}_${Date.now()}_${randSuffix}`;
  const txBetId = `tx_${params.slug}_${Date.now()}_${randSuffix}`;
  const meta = ARCADE_GAME_MAP[params.slug];
  const safeDesc = `${meta.shortTitle}: ${params.description}`.slice(0, 180);

  // Sandbox / 10-digit Member ID mode
  if (!isFirebaseConfigured || !params.uid || params.uid === SANDBOX_UID || !db) {
    const state = loadSandboxState();
    if (state.wallet.blocked) {
      throw new Error(state.wallet.blockedReason || 'Your account has been temporarily blocked.');
    }
    if (state.wallet.balance < totalAmount) {
      throw new Error('Insufficient wallet balance. Please recharge.');
    }
    const nowIso = new Date().toISOString();
    const afterBal = round2(state.wallet.balance - totalAmount);
    const ownerUid = state.wallet.uid || SANDBOX_UID;

    const bet: BetOrder = {
      betId,
      userId: ownerUid,
      periodId,
      displayPeriod,
      mode: ARCADE_MODE,
      selectionType: 'color',
      selectionValue: safeSelection,
      contractAmount: totalAmount,
      quantity: 1,
      totalAmount,
      fee,
      deliveryAmount,
      status: 'pending',
      payout: 0,
      createdAt: nowIso,
    };

    const betTx: WalletTransaction = {
      txId: txBetId,
      userId: ownerUid,
      type: 'bet',
      amount: -totalAmount,
      balanceAfter: afterBal,
      referenceId: betId,
      description: safeDesc,
      createdAt: nowIso,
    };

    state.wallet = { ...state.wallet, balance: afterBal, updatedAt: nowIso };
    state.bets = [bet, ...state.bets];
    state.transactions = [betTx, ...state.transactions].slice(0, 80);
    saveSandboxState(state);

    if (ownerUid && /^[0-9]{10}$/.test(ownerUid)) {
      void syncMemberGameLogToFirestore(ownerUid, bet);
    }

    return {
      bet,
      balanceAfterDebit: afterBal,
      isFirebase: false,
      uid: ownerUid,
    };
  }

  // Firebase atomic transaction
  const uid = params.uid;
  const userRef = doc(db, 'users', uid);
  const periodRef = doc(db, 'periods', periodId);
  const betRef = doc(db, 'bets', betId);
  const txBetRef = doc(db, 'transactions', txBetId);

  try {
    const afterBal = await runTransaction(db, async (transaction) => {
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

      const nextBal = round2(userData.balance - totalAmount);
      const periodDoc: GamePeriod = {
        periodId,
        displayPeriod,
        mode: ARCADE_MODE,
        price: Math.floor(50000 + cryptoRandomInt(40000)),
        winningNumber: Math.floor(cryptoRandomInt(10)),
        colors: ['green'],
        isOverride: false,
        settledBy: uid,
        settledAt: serverTimestamp(),
      };
      const betDoc: BetOrder = {
        betId,
        userId: uid,
        periodId,
        displayPeriod,
        mode: ARCADE_MODE,
        selectionType: 'color',
        selectionValue: safeSelection,
        contractAmount: totalAmount,
        quantity: 1,
        totalAmount,
        fee,
        deliveryAmount,
        status: 'pending',
        payout: 0,
        createdAt: serverTimestamp(),
      };
      const txDoc: WalletTransaction = {
        txId: txBetId,
        userId: uid,
        type: 'bet',
        amount: -totalAmount,
        balanceAfter: nextBal,
        referenceId: betId,
        description: safeDesc,
        createdAt: serverTimestamp(),
      };

      // Update balance atomically with bet, period, and ledger entry
      transaction.update(userRef, {
        balance: nextBal,
        updatedAt: serverTimestamp(),
      });
      transaction.set(periodRef, periodDoc);
      transaction.set(betRef, betDoc);
      transaction.set(txBetRef, txDoc);

      return nextBal;
    });

    const bet: BetOrder = {
      betId,
      userId: uid,
      periodId,
      displayPeriod,
      mode: ARCADE_MODE,
      selectionType: 'color',
      selectionValue: safeSelection,
      contractAmount: totalAmount,
      quantity: 1,
      totalAmount,
      fee,
      deliveryAmount,
      status: 'pending',
      payout: 0,
      createdAt: new Date().toISOString(),
    };

    return { bet, balanceAfterDebit: afterBal, isFirebase: true, uid };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient wallet') ||
        error.message.includes('Minimum amount') ||
        error.message.includes('Maximum amount') ||
        error.message.toLowerCase().includes('blocked'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `bets/${betId}`);
  }
}

/**
 * Step 2 (Atomic Settlement) — credits win/refund payout or marks bet lost.
 */
export async function settleArcadeStake(params: {
  pending: PendingArcadeBet;
  slug: ArcadeGameSlug;
  won: boolean;
  payout: number;
  winningNumber: number;
  resultDescription: string;
}): Promise<{ finalBalance: number; settledBet: BetOrder }> {
  const safeWinningNumber = Math.min(9, Math.max(0, Math.round(params.winningNumber)));
  const maxMult = params.slug === 'live_aviator' ? 100000 : 9;
  const safePayout = params.won
    ? Math.min(
        round2(Math.max(0, params.payout)),
        round2(params.pending.bet.totalAmount * maxMult),
        100000000
      )
    : 0;
  const didWin = params.won && safePayout > 0;
  const meta = ARCADE_GAME_MAP[params.slug];
  const txWinId = `win_${params.pending.bet.betId}`;
  const safeDesc = `${meta.shortTitle}: ${params.resultDescription}`.slice(0, 180);

  if (!params.pending.isFirebase || !db) {
    const state = loadSandboxState();
    const nowIso = new Date().toISOString();
    const ownerUid = state.wallet.uid || params.pending.uid || SANDBOX_UID;
    const finalBalance = didWin
      ? round2(state.wallet.balance + safePayout)
      : state.wallet.balance;

    const settledBet: BetOrder = {
      ...params.pending.bet,
      status: didWin ? 'won' : 'lost',
      payout: safePayout,
      winningNumber: safeWinningNumber,
      settledAt: nowIso,
    };

    const idx = state.bets.findIndex((b) => b.betId === params.pending.bet.betId);
    if (idx >= 0) {
      state.bets[idx] = settledBet;
    } else {
      state.bets = [settledBet, ...state.bets];
    }

    if (didWin) {
      state.wallet = { ...state.wallet, balance: finalBalance, updatedAt: nowIso };
      state.transactions = [
        {
          txId: txWinId,
          userId: ownerUid,
          type: 'win' as const,
          amount: safePayout,
          balanceAfter: finalBalance,
          referenceId: settledBet.betId,
          description: safeDesc,
          createdAt: nowIso,
        },
        ...state.transactions,
      ].slice(0, 80);
    }
    saveSandboxState(state);

    if (ownerUid && /^[0-9]{10}$/.test(ownerUid)) {
      void syncMemberGameLogToFirestore(ownerUid, settledBet);
    }

    return { finalBalance, settledBet };
  }

  const uid = params.pending.uid;
  const userRef = doc(db, 'users', uid);
  const betRef = doc(db, 'bets', params.pending.bet.betId);
  const txWinRef = doc(db, 'transactions', txWinId);

  const finalBalance = await runTransaction(db, async (transaction) => {
    const userSnap = await transaction.get(userRef);
    const baseBal = userSnap.exists()
      ? (userSnap.data() as UserWallet).balance
      : params.pending.balanceAfterDebit;

    transaction.update(betRef, {
      status: didWin ? 'won' : 'lost',
      payout: safePayout,
      winningNumber: safeWinningNumber,
      settledAt: serverTimestamp(),
    });

    if (didWin) {
      const creditedBal = round2(baseBal + safePayout);
      transaction.update(userRef, {
        balance: creditedBal,
        lastWinBetId: params.pending.bet.betId,
        updatedAt: serverTimestamp(),
      });
      transaction.set(txWinRef, {
        txId: txWinId,
        userId: uid,
        type: 'win',
        amount: safePayout,
        balanceAfter: creditedBal,
        referenceId: params.pending.bet.betId,
        description: safeDesc,
        createdAt: serverTimestamp(),
      });
      return creditedBal;
    }

    return baseBal;
  });

  void recordUserGameOpened(uid, null, params.slug, true);

  const settledBet: BetOrder = {
    ...params.pending.bet,
    status: didWin ? 'won' : 'lost',
    payout: safePayout,
    winningNumber: safeWinningNumber,
    settledAt: new Date().toISOString(),
  };

  return { finalBalance, settledBet };
}

/**
 * Convenience single-call debit + settle for instant 1-tap arcade games.
 */
export async function playInstantArcadeRound(params: {
  uid: string | null;
  slug: ArcadeGameSlug;
  selectionValue: string;
  amount: number;
  feePercent: number;
  betDescription: string;
  won: boolean;
  multiplier: number;
  isRefund?: boolean;
  winningNumber: number;
  resultDescription: string;
}): Promise<{ settledBet: BetOrder; payout: number; finalBalance: number }> {
  const pending = await debitArcadeStake({
    uid: params.uid,
    slug: params.slug,
    selectionValue: params.selectionValue,
    amount: params.amount,
    feePercent: params.feePercent,
    description: params.betDescription,
  });

  const payout = params.won
    ? calculateCappedPayout(
        pending.bet.totalAmount,
        pending.bet.deliveryAmount,
        params.multiplier,
        params.isRefund
      )
    : 0;

  const { finalBalance, settledBet } = await settleArcadeStake({
    pending,
    slug: params.slug,
    won: params.won,
    payout,
    winningNumber: params.winningNumber,
    resultDescription: params.resultDescription,
  });

  return { settledBet, payout, finalBalance };
}
