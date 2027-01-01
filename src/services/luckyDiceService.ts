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
  ColorChoice,
  GamePeriod,
  OperationType,
  UserWallet,
  WalletTransaction,
} from '../types/game';
import { round2 } from './gameEngine';
import { loadSandboxState, saveSandboxState } from './sandboxStore';
import { recordUserGameOpened, syncMemberGameLogToFirestore } from './adminUserService';

export type DiceChoice = 'down' | 'seven' | 'up';

export const DICE_MODE = 'bcone' as const;
export const MIN_DICE_BET = 10;
export const MAX_DICE_BET = 50000;

export function getDiceMultiplier(choice: DiceChoice): number {
  return choice === 'seven' ? 4.5 : 2.0;
}

export function diceChoiceToColor(choice: DiceChoice): ColorChoice {
  if (choice === 'down') return 'red';
  if (choice === 'seven') return 'violet';
  return 'green';
}

export function colorToDiceChoice(color?: string): DiceChoice {
  if (color === 'red') return 'down';
  if (color === 'violet') return 'seven';
  return 'up';
}

export function diceSumToChoice(sum: number): DiceChoice {
  if (sum < 7) return 'down';
  if (sum === 7) return 'seven';
  return 'up';
}

export function getDiceSumLabel(sum: number): string {
  if (sum < 7) return 'CHHOTA (2–6)';
  if (sum === 7) return 'LUCKY 7';
  return 'BADA (8–12)';
}

/**
 * Encodes (die1, die2) into a valid Firestore GamePeriod price (10000..99999)
 * so roll history can reconstruct exact dice faces even after page reload.
 * Encoding: 41000 + die1 * 100 + die2 * 10 + winningNumber
 */
export function encodeDicePrice(die1: number, die2: number, winningNumber: number): number {
  return 41000 + die1 * 100 + die2 * 10 + winningNumber;
}

export function decodeDicePrice(
  price?: number
): { die1: number; die2: number; sum: number } | null {
  if (typeof price !== 'number' || !Number.isFinite(price)) return null;
  const rounded = Math.round(price);
  if (rounded < 41110 || rounded > 41669) return null;
  const offset = rounded - 41000;
  const die1 = Math.floor(offset / 100);
  const die2 = Math.floor((offset % 100) / 10);
  if (die1 < 1 || die1 > 6 || die2 < 1 || die2 > 6) return null;
  return { die1, die2, sum: die1 + die2 };
}

export function getSandboxDicePeriodPriceMap(): Record<string, number> {
  const map: Record<string, number> = {};
  try {
    const state = loadSandboxState();
    const list = state.periods?.[DICE_MODE] || [];
    for (const p of list) {
      if (p.periodId && typeof p.price === 'number') {
        map[p.periodId] = p.price;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return map;
}

export function subscribeDicePeriodPriceMap(
  enabled: boolean,
  onData: (map: Record<string, number>) => void
): () => void {
  if (!enabled || !isFirebaseConfigured || !db) {
    onData({});
    return () => undefined;
  }
  const q = query(
    collection(db, 'periods'),
    where('mode', '==', DICE_MODE),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, number> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as GamePeriod;
        if (data.periodId && typeof data.price === 'number') {
          map[data.periodId] = data.price;
        }
      });
      onData(map);
    },
    (err) => {
      console.warn('Dice period price lookup warning:', err);
    }
  );
}

export function decodeDiceFromOrder(
  bet: BetOrder,
  periodPriceMap?: Record<string, number>
): { die1: number; die2: number; sum: number; exact: boolean } {
  // 1) Primary source of truth: exact dice saved directly on BetOrder
  if (
    typeof bet.diceDie1 === 'number' &&
    typeof bet.diceDie2 === 'number' &&
    bet.diceDie1 >= 1 &&
    bet.diceDie1 <= 6 &&
    bet.diceDie2 >= 1 &&
    bet.diceDie2 <= 6
  ) {
    const die1 = Math.round(bet.diceDie1);
    const die2 = Math.round(bet.diceDie2);
    return { die1, die2, sum: die1 + die2, exact: true };
  }

  // 2) Secondary exact source for older rolls: encoded GamePeriod price
  const priceFromMap = periodPriceMap?.[bet.periodId];
  const decodedFromPrice = decodeDicePrice(priceFromMap);
  if (decodedFromPrice) {
    return { ...decodedFromPrice, exact: true };
  }

  // 3) Legacy fallback only if neither dice fields nor period price exist
  const num = typeof bet.winningNumber === 'number' ? bet.winningNumber : 5;
  const outcome: DiceChoice =
    num === 0 || num === 5 ? 'seven' : num % 2 === 1 ? 'up' : 'down';
  const pool: [number, number][] = [];
  for (let d1 = 1; d1 <= 6; d1++) {
    for (let d2 = 1; d2 <= 6; d2++) {
      if (diceSumToChoice(d1 + d2) === outcome) {
        pool.push([d1, d2]);
      }
    }
  }
  const seed = bet.betId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const [die1, die2] = pool[seed % pool.length] || [3, 4];
  return { die1, die2, sum: die1 + die2, exact: false };
}

export function calculateDiceWin(
  amount: number,
  choice: DiceChoice,
  feePercent: number
): {
  fee: number;
  deliveryAmount: number;
  multiplier: number;
  potentialWin: number;
} {
  const safeAmount = Math.max(0, round2(amount));
  const feeRate = Math.min(5, Math.max(0, feePercent)) / 100;
  const fee = round2(safeAmount * feeRate);
  const deliveryAmount = round2(safeAmount - fee);
  const multiplier = getDiceMultiplier(choice);
  const potentialWin = round2(deliveryAmount * multiplier);
  return { fee, deliveryAmount, multiplier, potentialWin };
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function rollSingleDie(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(1);
    // Rejection sampling: 252 is divisible by 6 (no modulo bias)
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < 252) {
        return (buf[0] % 6) + 1;
      }
    }
  }
  return Math.floor(Math.random() * 6) + 1;
}

function pickWinningDigitForOutcome(outcome: DiceChoice): {
  winningNumber: number;
  colors: ColorChoice[];
} {
  if (outcome === 'down') {
    const pool = [2, 4, 6, 8];
    const n = pool[Math.floor(Math.random() * pool.length)];
    return { winningNumber: n, colors: ['red'] };
  }
  if (outcome === 'seven') {
    const n = Math.random() < 0.5 ? 0 : 5;
    return {
      winningNumber: n,
      colors: n === 0 ? ['red', 'violet'] : ['green', 'violet'],
    };
  }
  const pool = [1, 3, 7, 9];
  const n = pool[Math.floor(Math.random() * pool.length)];
  return { winningNumber: n, colors: ['green'] };
}

export interface DiceRollResult {
  bet: BetOrder;
  choice: DiceChoice;
  outcome: DiceChoice;
  die1: number;
  die2: number;
  sum: number;
  won: boolean;
  payout: number;
  newBalance: number;
}

export async function playLuckyDiceRoll(params: {
  uid: string | null;
  choice: DiceChoice;
  amount: number;
  feePercent: number;
}): Promise<DiceRollResult> {
  const totalAmount = round2(params.amount);
  if (!Number.isFinite(totalAmount) || totalAmount < MIN_DICE_BET) {
    throw new Error(`Minimum amount is ₹${MIN_DICE_BET}.`);
  }
  if (totalAmount > MAX_DICE_BET) {
    throw new Error(`Maximum amount is ₹${MAX_DICE_BET.toLocaleString('en-IN')}.`);
  }

  const { fee, deliveryAmount, potentialWin } = calculateDiceWin(
    totalAmount,
    params.choice,
    params.feePercent
  );
  if (deliveryAmount <= 0) {
    throw new Error('Invalid bet amount.');
  }

  // Prefix with '0' so dice periods sort below Parity's '2027...' periods in Firestore limit(60)
  const displayPeriod = `0${String(Date.now())}`;
  const periodId = `${displayPeriod}_${DICE_MODE}`;
  const betId = generateId('dice');
  const txBetId = generateId('tx_dice');
  const txWinId = `win_${betId}`;

  const die1 = rollSingleDie();
  const die2 = rollSingleDie();
  const sum = die1 + die2;
  const outcome = diceSumToChoice(sum);
  const won = params.choice === outcome;
  const payout = won ? potentialWin : 0;

  const selectionColor = diceChoiceToColor(params.choice);
  const { winningNumber, colors } = pickWinningDigitForOutcome(outcome);
  const price = encodeDicePrice(die1, die2, winningNumber);
  const choiceLabel =
    params.choice === 'down' ? 'DOWN 2-6' : params.choice === 'seven' ? 'LUCKY 7' : 'UP 8-12';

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
      mode: DICE_MODE,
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
      diceDie1: die1,
      diceDie2: die2,
      createdAt: nowIso,
      settledAt: nowIso,
    };

    const period: GamePeriod = {
      periodId,
      displayPeriod,
      mode: DICE_MODE,
      price,
      winningNumber,
      colors,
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
      description: `Lucky Dice (${choiceLabel}) ₹${totalAmount.toFixed(0)}`,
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
        description: `Win Lucky Dice (${die1}+${die2}=${sum}) +₹${payout.toFixed(2)}`,
        createdAt: nowIso,
      });
    }

    state.wallet = {
      ...state.wallet,
      balance: finalBalance,
      updatedAt: nowIso,
    };
    state.bets = [bet, ...state.bets];
    state.periods[DICE_MODE] = [period, ...(state.periods[DICE_MODE] || [])].slice(0, 60);
    state.transactions = [...nextTxs, ...state.transactions].slice(0, 50);
    saveSandboxState(state);

    if (state.wallet.uid && /^[0-9]{10}$/.test(state.wallet.uid)) {
      void syncMemberGameLogToFirestore(state.wallet.uid, bet);
    }

    return {
      bet,
      choice: params.choice,
      outcome,
      die1,
      die2,
      sum,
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
        mode: DICE_MODE,
        price,
        winningNumber,
        colors,
        isOverride: false,
        settledBy: uid,
        settledAt: serverTimestamp(),
      };

      const betDoc: BetOrder = {
        betId,
        userId: uid,
        periodId,
        displayPeriod,
        mode: DICE_MODE,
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
        description: `Lucky Dice (${choiceLabel}) ₹${totalAmount.toFixed(0)}`,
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

    const finalBalance = await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const userData = userSnap.exists() ? (userSnap.data() as UserWallet) : null;
      const baseBal = userData ? userData.balance : afterBetBalance;

      transaction.update(betRef, {
        status: won ? 'won' : 'lost',
        payout,
        winningNumber,
        diceDie1: die1,
        diceDie2: die2,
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
          description: `Win Lucky Dice (${die1}+${die2}=${sum}) +₹${payout.toFixed(2)}`,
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
      mode: DICE_MODE,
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
      diceDie1: die1,
      diceDie2: die2,
      createdAt: new Date().toISOString(),
      settledAt: new Date().toISOString(),
    };

    void recordUserGameOpened(uid, null, 'lucky_dice', true);

    return {
      bet: settledBet,
      choice: params.choice,
      outcome,
      die1,
      die2,
      sum,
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
