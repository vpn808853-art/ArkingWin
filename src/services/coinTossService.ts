import {
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  SANDBOX_UID,
} from '../config/firebase';
import {
  BetOrder,
  ColorChoice,
  GamePeriod,
  OperationType,
  UserWallet,
  WalletTransaction,
} from '../types/game';
import { round2 } from './gameEngine';
import { loadSandboxState, saveSandboxState } from './sandboxStore';
import { recordUserGameOpened, syncMemberGameLogToFirestore } from './adminUserService';

export type CoinSide = 'head' | 'tail';

export const COIN_MODE = 'sapre' as const;
export const MIN_COIN_BET = 10;
export const MAX_COIN_BET = 50000;

export function coinSideToColor(side: CoinSide): ColorChoice {
  return side === 'head' ? 'green' : 'red';
}

export function colorToCoinSide(color?: string): CoinSide {
  return color === 'green' ? 'head' : 'tail';
}

export function numberToCoinSide(num?: number): CoinSide {
  if (typeof num !== 'number') return 'head';
  return num % 2 === 1 ? 'head' : 'tail';
}

export function calculateCoinTossWin(amount: number, feePercent: number): {
  fee: number;
  deliveryAmount: number;
  potentialWin: number;
} {
  const safeAmount = Math.max(0, round2(amount));
  const feeRate = Math.min(5, Math.max(0, feePercent)) / 100;
  const fee = round2(safeAmount * feeRate);
  const deliveryAmount = round2(safeAmount - fee);
  const potentialWin = round2(deliveryAmount * 2);
  return { fee, deliveryAmount, potentialWin };
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function cryptoRandomBit(): 0 | 1 {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] & 1) as 0 | 1;
  }
  return Math.random() < 0.5 ? 0 : 1;
}

function pickWinningDigitForSide(side: CoinSide): number {
  const pool = side === 'head' ? [1, 3, 7, 9] : [2, 4, 6, 8];
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(1);
    crypto.getRandomValues(buf);
    return pool[buf[0] % pool.length];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface CoinFlipResult {
  bet: BetOrder;
  pick: CoinSide;
  outcome: CoinSide;
  winningNumber: number;
  won: boolean;
  payout: number;
  newBalance: number;
}

export async function playCoinTossFlip(params: {
  uid: string | null;
  pick: CoinSide;
  amount: number;
  feePercent: number;
}): Promise<CoinFlipResult> {
  const totalAmount = round2(params.amount);
  if (!Number.isFinite(totalAmount) || totalAmount < MIN_COIN_BET) {
    throw new Error(`Minimum amount is ₹${MIN_COIN_BET}.`);
  }
  if (totalAmount > MAX_COIN_BET) {
    throw new Error(`Maximum amount is ₹${MAX_COIN_BET.toLocaleString('en-IN')}.`);
  }

  const { fee, deliveryAmount, potentialWin } = calculateCoinTossWin(
    totalAmount,
    params.feePercent
  );
  if (deliveryAmount <= 0) {
    throw new Error('Invalid bet amount.');
  }

  // Prefix with '0' so coin toss periods sort below Parity's '2027...' periods in Firestore limit(60)
  const displayPeriod = `0${String(Date.now())}`;
  const periodId = `${displayPeriod}_${COIN_MODE}`;
  const betId = generateId('coin');
  const txBetId = generateId('tx_coin');
  const txWinId = `win_${betId}`;

  const selectionColor = coinSideToColor(params.pick);
  const outcome: CoinSide = cryptoRandomBit() === 1 ? 'head' : 'tail';
  const winningNumber = pickWinningDigitForSide(outcome);
  const winningColor = coinSideToColor(outcome);
  const won = params.pick === outcome;
  const payout = won ? potentialWin : 0;
  const price = 25000 + (winningNumber * 317 + (Date.now() % 9000)) % 50000;

  // Sandbox / 10-digit Member ID Mode (works on static hosts like arking.in)
  if (!isFirebaseConfigured || !params.uid || params.uid === SANDBOX_UID || !db) {
    const state = loadSandboxState();
    if (state.wallet.balance < totalAmount) {
      throw new Error('Insufficient wallet balance. Please recharge.');
    }

    const nowIso = new Date().toISOString();
    const afterBetBalance = round2(state.wallet.balance - totalAmount);
    const finalBalance = won ? round2(afterBetBalance + payout) : afterBetBalance;

    const bet: BetOrder = {
      betId,
      userId: state.wallet.uid || SANDBOX_UID,
      periodId,
      displayPeriod,
      mode: COIN_MODE,
      selectionType: 'color',
      selectionValue: selectionColor,
      contractAmount: totalAmount,
      quantity: 1,
      totalAmount,
      fee,
      deliveryAmount,
      status: won ? 'won' : 'lost',
      payout,
      winningNumber,
      createdAt: nowIso,
      settledAt: nowIso,
    };

    const period: GamePeriod = {
      periodId,
      displayPeriod,
      mode: COIN_MODE,
      price,
      winningNumber,
      colors: [winningColor],
      isOverride: false,
      settledBy: state.wallet.uid || SANDBOX_UID,
      settledAt: nowIso,
    };

    const betTx: WalletTransaction = {
      txId: txBetId,
      userId: state.wallet.uid || SANDBOX_UID,
      type: 'bet',
      amount: -totalAmount,
      balanceAfter: afterBetBalance,
      referenceId: betId,
      description: `Coin Toss (${params.pick.toUpperCase()}) ₹${totalAmount.toFixed(0)}`,
      createdAt: nowIso,
    };

    const nextTxs: WalletTransaction[] = [betTx];
    if (won) {
      nextTxs.unshift({
        txId: txWinId,
        userId: state.wallet.uid || SANDBOX_UID,
        type: 'win',
        amount: payout,
        balanceAfter: finalBalance,
        referenceId: betId,
        description: `Win Coin Toss (${outcome.toUpperCase()}) +₹${payout.toFixed(2)}`,
        createdAt: nowIso,
      });
    }

    state.wallet = {
      ...state.wallet,
      balance: finalBalance,
      updatedAt: nowIso,
    };
    state.bets = [bet, ...state.bets];
    state.periods[COIN_MODE] = [period, ...(state.periods[COIN_MODE] || [])].slice(0, 30);
    state.transactions = [...nextTxs, ...state.transactions].slice(0, 50);
    saveSandboxState(state);

    if (state.wallet.uid && /^[0-9]{10}$/.test(state.wallet.uid)) {
      void syncMemberGameLogToFirestore(state.wallet.uid, bet);
    }

    return {
      bet,
      pick: params.pick,
      outcome,
      winningNumber,
      won,
      payout,
      newBalance: finalBalance,
    };
  }

  // Firebase Atomic Flow (2-step strictly matching deployed firestore.rules)
  const uid = params.uid;
  const userRef = doc(db, 'users', uid);
  const periodRef = doc(db, 'periods', periodId);
  const betRef = doc(db, 'bets', betId);
  const txBetRef = doc(db, 'transactions', txBetId);
  const txWinRef = doc(db, 'transactions', txWinId);

  try {
    // Step 1: Deduct stake, create pending bet, record bet tx, and commit period outcome
    const afterBetBalance = await runTransaction(db, async (transaction) => {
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
        mode: COIN_MODE,
        price,
        winningNumber,
        colors: [winningColor],
        isOverride: false,
        settledBy: uid,
        settledAt: serverTimestamp(),
      };

      const betDoc: BetOrder = {
        betId,
        userId: uid,
        periodId,
        displayPeriod,
        mode: COIN_MODE,
        selectionType: 'color',
        selectionValue: selectionColor,
        contractAmount: totalAmount,
        quantity: 1,
        totalAmount,
        fee,
        deliveryAmount,
        status: 'pending',
        payout: 0,
        createdAt: serverTimestamp(),
      };

      const betTxDoc: WalletTransaction = {
        txId: txBetId,
        userId: uid,
        type: 'bet',
        amount: -totalAmount,
        balanceAfter: nextBal,
        referenceId: betId,
        description: `Coin Toss (${params.pick.toUpperCase()}) ₹${totalAmount.toFixed(0)}`,
        createdAt: serverTimestamp(),
      };

      transaction.update(userRef, {
        balance: nextBal,
        updatedAt: serverTimestamp(),
      });
      transaction.set(periodRef, periodDoc);
      transaction.set(betRef, betDoc);
      transaction.set(txBetRef, betTxDoc);

      return nextBal;
    });

    // Step 2: Settle bet & credit 2x payout atomically if won
    const finalBalance = await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const userData = userSnap.exists() ? (userSnap.data() as UserWallet) : null;
      const baseBal = userData ? userData.balance : afterBetBalance;

      transaction.update(betRef, {
        status: won ? 'won' : 'lost',
        payout,
        winningNumber,
        settledAt: serverTimestamp(),
      });

      if (won) {
        const creditedBal = round2(baseBal + payout);
        transaction.update(userRef, {
          balance: creditedBal,
          lastWinBetId: betId,
          updatedAt: serverTimestamp(),
        });
        transaction.set(txWinRef, {
          txId: txWinId,
          userId: uid,
          type: 'win',
          amount: payout,
          balanceAfter: creditedBal,
          referenceId: betId,
          description: `Win Coin Toss (${outcome.toUpperCase()}) +₹${payout.toFixed(2)}`,
          createdAt: serverTimestamp(),
        });
        return creditedBal;
      }

      return baseBal;
    });

    const settledBet: BetOrder = {
      betId,
      userId: uid,
      periodId,
      displayPeriod,
      mode: COIN_MODE,
      selectionType: 'color',
      selectionValue: selectionColor,
      contractAmount: totalAmount,
      quantity: 1,
      totalAmount,
      fee,
      deliveryAmount,
      status: won ? 'won' : 'lost',
      payout,
      winningNumber,
      createdAt: new Date().toISOString(),
      settledAt: new Date().toISOString(),
    };

    void recordUserGameOpened(uid, null, 'coin_toss', true);

    return {
      bet: settledBet,
      pick: params.pick,
      outcome,
      winningNumber,
      won,
      payout,
      newBalance: finalBalance,
    };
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
