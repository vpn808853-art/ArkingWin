import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Dices,
  History,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  calculateDiceWin,
  colorToDiceChoice,
  decodeDiceFromOrder,
  DICE_MODE,
  DiceChoice,
  DiceRollResult,
  getDiceSumLabel,
  getSandboxDicePeriodPriceMap,
  MAX_DICE_BET,
  MIN_DICE_BET,
  playLuckyDiceRoll,
  subscribeDicePeriodPriceMap,
} from '../services/luckyDiceService';
import { SANDBOX_UID } from '../config/firebase';
import { BetOrder, ToastKind } from '../types/game';
import { FullscreenGameShell } from './FullscreenGameShell';

interface LuckyDiceGameProps {
  uid: string | null;
  balance: number;
  serviceFeePercent: number;
  bets: BetOrder[];
  onClose: () => void;
  onRecharge: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

const QUICK_AMOUNTS = [10, 50, 100, 500];

const PIP_MAP: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DiceFace({
  value,
  rolling,
  tone,
}: {
  value: number;
  rolling: boolean;
  tone: 'ivory' | 'gold';
}) {
  const pips = PIP_MAP[value] || PIP_MAP[1];
  const isIvory = tone === 'ivory';
  return (
    <div
      className={`w-24 h-24 sm:w-28 sm:h-28 rounded-3xl p-3.5 sm:p-4 grid grid-cols-3 grid-rows-3 gap-1.5 transition-all duration-300 select-none ${
        isIvory
          ? 'bg-gradient-to-br from-white via-slate-50 to-slate-200 border-b-[6px] border-slate-400 shadow-[0_16px_30px_-6px_rgba(15,23,42,0.58),inset_0_3px_0_rgba(255,255,255,0.95)]'
          : 'bg-gradient-to-br from-amber-200 via-amber-400 to-orange-500 border-b-[6px] border-amber-700 shadow-[0_16px_30px_-6px_rgba(245,158,11,0.58),inset_0_3px_0_rgba(255,255,255,0.75)]'
      } ${rolling ? 'animate-bounce scale-95 rotate-12' : 'scale-100 rotate-0'}`}
    >
      {Array.from({ length: 9 }).map((_, idx) => {
        const active = pips.includes(idx);
        return (
          <div key={idx} className="flex items-center justify-center">
            {active ? (
              <span
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full shadow-[inset_0_2px_3px_rgba(0,0,0,0.45)] ${
                  isIvory
                    ? value === 1 || value === 6
                      ? 'bg-rose-600'
                      : 'bg-slate-900'
                    : 'bg-slate-950'
                }`}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function LuckyDiceGame({
  uid,
  balance,
  serviceFeePercent,
  bets,
  onClose,
  onRecharge,
  onToast,
}: LuckyDiceGameProps) {
  const [selectedChoice, setSelectedChoice] = useState<DiceChoice>('up');
  const [amountInput, setAmountInput] = useState<string>('50');
  const [isRolling, setIsRolling] = useState(false);
  const [die1, setDie1] = useState(4);
  const [die2, setDie2] = useState(5);
  const [lastResult, setLastResult] = useState<DiceRollResult | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [firebasePeriodPrices, setFirebasePeriodPrices] = useState<Record<string, number>>({});
  const shuffleRef = useRef<number | null>(null);
  const doneRef = useRef<number | null>(null);
  const initializedFromHistoryRef = useRef(false);
  const preRollIdsRef = useRef<Set<string> | null>(null);
  const sessionExactDiceRef = useRef<Record<string, { die1: number; die2: number; sum: number }>>({});

  const isFirebaseUser = Boolean(
    uid && uid !== SANDBOX_UID && !/^[0-9]{10}$/.test(uid)
  );

  useEffect(() => {
    if (!isFirebaseUser) {
      setFirebasePeriodPrices({});
      return;
    }
    return subscribeDicePeriodPriceMap(true, setFirebasePeriodPrices);
  }, [isFirebaseUser]);

  useEffect(() => {
    return () => {
      if (shuffleRef.current !== null) window.clearInterval(shuffleRef.current);
      if (doneRef.current !== null) window.clearTimeout(doneRef.current);
    };
  }, []);

  const parsedAmount = useMemo(() => {
    const num = Number(amountInput);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.floor(num * 100) / 100;
  }, [amountInput]);

  const { fee, multiplier, potentialWin } = useMemo(
    () => calculateDiceWin(parsedAmount, selectedChoice, serviceFeePercent),
    [parsedAmount, selectedChoice, serviceFeePercent]
  );

  const diceBets = useMemo(
    () => bets.filter((b) => b.mode === DICE_MODE),
    [bets]
  );

  const periodPriceMap = useMemo(() => {
    const sandboxMap = getSandboxDicePeriodPriceMap();
    return { ...sandboxMap, ...firebasePeriodPrices };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebasePeriodPrices, diceBets.length, lastResult?.bet.betId]);

  const resolveDice = (bet: BetOrder) => {
    const cached = sessionExactDiceRef.current[bet.betId];
    if (cached) {
      return { ...cached, exact: true };
    }
    return decodeDiceFromOrder(bet, periodPriceMap);
  };

  const visibleDiceBets = useMemo(
    () =>
      isRolling && preRollIdsRef.current
        ? diceBets.filter((b) => preRollIdsRef.current?.has(b.betId))
        : diceBets,
    [diceBets, isRolling]
  );

  // Sync initial big dice faces with the latest recorded roll so stage matches Last Rolls
  useEffect(() => {
    if (initializedFromHistoryRef.current || isRolling || lastResult) return;
    if (visibleDiceBets.length > 0) {
      const latest = resolveDice(visibleDiceBets[0]);
      setDie1(latest.die1);
      setDie2(latest.die2);
      initializedFromHistoryRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleDiceBets, isRolling, lastResult, periodPriceMap]);

  const recentRolls = useMemo(() => {
    return visibleDiceBets.slice(0, 12).map((b) => {
      const decoded = resolveDice(b);
      const outcome: DiceChoice =
        decoded.sum < 7 ? 'down' : decoded.sum === 7 ? 'seven' : 'up';
      return {
        id: b.betId,
        die1: decoded.die1,
        die2: decoded.die2,
        sum: decoded.sum,
        outcome,
        won: b.status === 'won',
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleDiceBets, periodPriceMap]);

  const insufficientBalance = parsedAmount > 0 && parsedAmount > balance;
  const isAmountInvalid =
    parsedAmount < MIN_DICE_BET || parsedAmount > MAX_DICE_BET;

  const choiceLabel =
    selectedChoice === 'down'
      ? 'CHHOTA (2–6)'
      : selectedChoice === 'seven'
        ? 'LUCKY 7'
        : 'BADA (8–12)';

  const handleRoll = async () => {
    if (isRolling) return;

    if (parsedAmount < MIN_DICE_BET) {
      onToast('warning', `Minimum ₹${MIN_DICE_BET} chuno`, 'Khelne ke liye kam se kam ₹10 daalein.');
      return;
    }
    if (parsedAmount > MAX_DICE_BET) {
      onToast(
        'warning',
        `Maximum ₹${MAX_DICE_BET.toLocaleString('en-IN')}`,
        'Ek roll mein isse zyada nahi laga sakte.'
      );
      return;
    }
    if (balance < parsedAmount) {
      onToast('warning', 'Balance kam hai', 'Pehle Recharge karke wallet mein paisa add karein.');
      onRecharge();
      return;
    }

    preRollIdsRef.current = new Set(diceBets.map((b) => b.betId));
    setIsRolling(true);
    setLastResult(null);

    shuffleRef.current = window.setInterval(() => {
      setDie1(Math.floor(Math.random() * 6) + 1);
      setDie2(Math.floor(Math.random() * 6) + 1);
    }, 95);

    try {
      const result = await playLuckyDiceRoll({
        uid,
        choice: selectedChoice,
        amount: parsedAmount,
        feePercent: serviceFeePercent,
      });

      // Cache exact roll result so Last Rolls / My Rolls / Stage always agree
      sessionExactDiceRef.current[result.bet.betId] = {
        die1: result.die1,
        die2: result.die2,
        sum: result.sum,
      };

      doneRef.current = window.setTimeout(() => {
        if (shuffleRef.current !== null) {
          window.clearInterval(shuffleRef.current);
          shuffleRef.current = null;
        }
        preRollIdsRef.current = null;
        setDie1(result.die1);
        setDie2(result.die2);
        setIsRolling(false);
        setLastResult(result);
        if (result.won) {
          onToast(
            'success',
            `🎲 You Won ₹${result.payout.toFixed(2)}!`,
            `Dice aaya ${result.die1} + ${result.die2} = ${result.sum}`
          );
        } else {
          onToast(
            'info',
            `Dice aaya ${result.die1} + ${result.die2} = ${result.sum}`,
            'Agli baar phir try karein!'
          );
        }
      }, 950);
    } catch (err) {
      if (shuffleRef.current !== null) {
        window.clearInterval(shuffleRef.current);
        shuffleRef.current = null;
      }
      preRollIdsRef.current = null;
      setIsRolling(false);
      onToast(
        'error',
        'Roll nahi ho paya',
        err instanceof Error ? err.message : 'Thodi der baad try karein.'
      );
    }
  };

  const currentSum = die1 + die2;
  const currentSumLabel = getDiceSumLabel(currentSum);

  return (
    <FullscreenGameShell
      title="Lucky Dice · 7 Up Down"
      subtitle="Chhota 2× · Lucky 7 = 4.5× · Bada 2×"
      themeClass="bg-gradient-to-br from-[#14102E] via-[#1E1B4B] to-[#312E81]"
      balance={balance}
      onClose={onClose}
      onRecharge={onRecharge}
    >
      {/* Simple 3-step guide */}
      <div className="grid grid-cols-3 gap-1.5 text-[10px] sm:text-[11px]">
        <div className="rounded-xl bg-white/8 ring-1 ring-white/10 px-2 py-1.5 text-center font-semibold text-rose-200">
          Chhota 2–6 · <strong>2×</strong>
        </div>
        <div className="rounded-xl bg-amber-400/15 ring-1 ring-amber-300/30 px-2 py-1.5 text-center font-bold text-amber-200">
          Lucky 7 · <strong>4.5×</strong>
        </div>
        <div className="rounded-xl bg-white/8 ring-1 ring-white/10 px-2 py-1.5 text-center font-semibold text-emerald-200">
          Bada 8–12 · <strong>2×</strong>
        </div>
      </div>

      {/* Twin 3D Dice Stage */}
      <div className="relative overflow-hidden rounded-3xl bg-black/30 ring-1 ring-white/12 p-5 sm:p-7 flex-1 min-h-[210px] flex flex-col items-center justify-center shadow-[inset_0_3px_16px_rgba(0,0,0,0.5)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -left-10 h-48 w-48 rounded-full bg-violet-400/22 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -right-10 h-48 w-48 rounded-full bg-amber-400/20 blur-3xl"
        />

        <div className="relative z-10 flex items-center justify-center gap-4 sm:gap-6">
          <DiceFace value={die1} rolling={isRolling} tone="ivory" />
          <span className="text-2xl font-black text-white/50 select-none">+</span>
          <DiceFace value={die2} rolling={isRolling} tone="gold" />
        </div>

        <div className="relative z-10 mt-5 min-h-[44px] w-full flex items-center justify-center">
          {isRolling ? (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-400/20 ring-1 ring-violet-300/40 text-violet-100 text-xs font-extrabold animate-pulse">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Dice ghoom rahe hain...</span>
            </div>
          ) : lastResult ? (
            <div
              className={`w-full rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm font-extrabold ring-1 ${
                lastResult.won
                  ? 'bg-emerald-500/25 ring-emerald-400/50 text-emerald-100'
                  : 'bg-rose-500/20 ring-rose-400/45 text-rose-100'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {lastResult.won ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
                )}
                <span className="truncate">
                  {lastResult.die1}+{lastResult.die2} = {lastResult.sum} ({getDiceSumLabel(lastResult.sum)})
                </span>
              </div>
              <span className="font-mono tabular-nums shrink-0">
                {lastResult.won
                  ? `+₹${lastResult.payout.toFixed(2)}`
                  : `-₹${lastResult.bet.totalAmount.toFixed(0)}`}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs text-slate-200 font-semibold">
              <span className="px-2.5 py-1 rounded-lg bg-white/10 font-mono tabular-nums text-amber-300">
                {die1} + {die2} = {currentSum}
              </span>
              <span className="text-slate-300">· {currentSumLabel}</span>
            </div>
          )}
        </div>
      </div>

      {/* Controls Dock */}
      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 sm:p-4 space-y-3 backdrop-blur-xs">
        {/* Choice Grid: CHHOTA / LUCKY 7 / BADA */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={isRolling}
            onClick={() => setSelectedChoice('down')}
            className={`min-h-[66px] rounded-2xl px-2 py-2 flex flex-col items-center justify-center text-center transition-all cursor-pointer select-none ${
              selectedChoice === 'down'
                ? 'bg-gradient-to-b from-rose-400 via-rose-500 to-rose-600 text-white border-b-[4px] border-rose-900 shadow-[0_8px_18px_-4px_rgba(244,63,94,0.6),inset_0_2px_0_rgba(255,255,255,0.45)] -translate-y-[1px]'
                : 'bg-white/10 hover:bg-white/15 text-rose-100 border-b-[4px] border-black/40 ring-1 ring-white/12'
            } active:translate-y-[2px] active:border-b-[1px] disabled:opacity-60`}
          >
            <TrendingDown className="w-4 h-4 mb-0.5" />
            <span className="text-xs font-black leading-tight">CHHOTA</span>
            <span className="text-[10px] font-bold opacity-85">2–6 · 2.0×</span>
          </button>

          <button
            type="button"
            disabled={isRolling}
            onClick={() => setSelectedChoice('seven')}
            className={`min-h-[66px] rounded-2xl px-2 py-2 flex flex-col items-center justify-center text-center transition-all cursor-pointer select-none ${
              selectedChoice === 'seven'
                ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 border-b-[4px] border-amber-700 shadow-[0_8px_18px_-4px_rgba(245,158,11,0.65),inset_0_2px_0_rgba(255,255,255,0.65)] -translate-y-[1px]'
                : 'bg-white/10 hover:bg-white/15 text-amber-100 border-b-[4px] border-black/40 ring-1 ring-white/12'
            } active:translate-y-[2px] active:border-b-[1px] disabled:opacity-60`}
          >
            <span className="text-base font-black leading-none mb-0.5">7</span>
            <span className="text-xs font-black leading-tight">LUCKY 7</span>
            <span className="text-[10px] font-bold opacity-85">Exact · 4.5×</span>
          </button>

          <button
            type="button"
            disabled={isRolling}
            onClick={() => setSelectedChoice('up')}
            className={`min-h-[66px] rounded-2xl px-2 py-2 flex flex-col items-center justify-center text-center transition-all cursor-pointer select-none ${
              selectedChoice === 'up'
                ? 'bg-gradient-to-b from-emerald-400 via-emerald-500 to-teal-600 text-slate-950 border-b-[4px] border-teal-900 shadow-[0_8px_18px_-4px_rgba(16,185,129,0.55),inset_0_2px_0_rgba(255,255,255,0.55)] -translate-y-[1px]'
                : 'bg-white/10 hover:bg-white/15 text-emerald-100 border-b-[4px] border-black/40 ring-1 ring-white/12'
            } active:translate-y-[2px] active:border-b-[1px] disabled:opacity-60`}
          >
            <TrendingUp className="w-4 h-4 mb-0.5" />
            <span className="text-xs font-black leading-tight">BADA</span>
            <span className="text-[10px] font-bold opacity-85">8–12 · 2.0×</span>
          </button>
        </div>

        {/* Amount Chips */}
        <div className="grid grid-cols-4 gap-2">
          {QUICK_AMOUNTS.map((amt) => {
            const active = parsedAmount === amt;
            return (
              <button
                key={amt}
                type="button"
                disabled={isRolling}
                onClick={() => setAmountInput(String(amt))}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold font-mono tabular-nums transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-slate-950 border-b-[3px] border-slate-300 shadow-sm -translate-y-[1px]'
                    : 'bg-white/10 hover:bg-white/16 text-white ring-1 ring-white/12 border-b-[3px] border-black/30'
                } active:translate-y-[1px] disabled:opacity-60`}
              >
                ₹{amt}
              </button>
            );
          })}
        </div>

        {/* Input & Win Preview */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-extrabold text-amber-300">
              ₹
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={MIN_DICE_BET}
              max={MAX_DICE_BET}
              value={amountInput}
              disabled={isRolling}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Enter amount"
              aria-label="Lucky Dice bet amount in rupees"
              className="w-full min-h-[44px] pl-7 pr-3 rounded-xl bg-black/35 border border-white/15 focus:border-amber-400 focus:outline-none text-sm font-extrabold font-mono tabular-nums text-white placeholder:text-slate-400"
            />
          </div>

          <div className="rounded-xl bg-amber-400/15 ring-1 ring-amber-300/35 px-3 py-1.5 text-right shrink-0 min-w-[120px]">
            <p className="text-[10px] font-semibold text-amber-100/90 leading-tight">
              Jeetne par ({multiplier}×)
            </p>
            <p className="text-sm font-extrabold font-mono tabular-nums text-amber-300 leading-tight mt-0.5">
              ₹{potentialWin.toFixed(2)}
            </p>
          </div>
        </div>

        {parsedAmount >= MIN_DICE_BET && serviceFeePercent > 0 && (
          <p className="text-[10px] text-slate-300/75 text-right">
            Min ₹{MIN_DICE_BET} · Fee ({serviceFeePercent}%): ₹{fee.toFixed(2)} · {multiplier}× net stake
          </p>
        )}

        {/* Roll Button */}
        {insufficientBalance ? (
          <button
            type="button"
            onClick={onRecharge}
            className="w-full min-h-[52px] rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 font-black text-sm border-b-[4px] border-amber-700 shadow-[0_10px_22px_-6px_rgba(245,158,11,0.55),inset_0_2px_0_rgba(255,255,255,0.65)] active:translate-y-[2px] active:border-b-[1px] transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Wallet className="w-4 h-4" />
            <span>Balance Kam Hai — Recharge Karein</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isRolling || isAmountInvalid}
            onClick={handleRoll}
            className="w-full min-h-[52px] rounded-2xl bg-gradient-to-b from-violet-400 via-fuchsia-500 to-purple-600 hover:brightness-105 text-white font-black text-sm border-b-[4px] border-purple-950 shadow-[0_10px_22px_-6px_rgba(168,85,247,0.6),inset_0_2px_0_rgba(255,255,255,0.45)] active:translate-y-[2px] active:border-b-[1px] transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Dices className="w-4 h-4" />
            <span>
              {isRolling
                ? 'Dice Roll Ho Rahe Hain...'
                : `Roll Dice · ${choiceLabel} · ₹${parsedAmount || 0}`}
            </span>
          </button>
        )}

        {/* Last Rolls + History */}
        <div className="pt-2.5 border-t border-white/10">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
              <History className="w-3.5 h-3.5 text-amber-300" />
              <span>{recentRolls.length > 0 ? 'Last Rolls' : 'No rolls yet'}</span>
            </div>
            {visibleDiceBets.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer"
              >
                {showHistory ? 'Hide History' : `My Rolls (${visibleDiceBets.length})`}
              </button>
            )}
          </div>

          {recentRolls.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {recentRolls.map((r) => (
                <span
                  key={r.id}
                  title={`${r.die1} + ${r.die2} = ${r.sum}`}
                  className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-black font-mono tabular-nums shadow-xs ring-1 ${
                    r.outcome === 'seven'
                      ? 'bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 ring-amber-200/80'
                      : r.outcome === 'up'
                        ? 'bg-gradient-to-br from-emerald-300 to-teal-600 text-slate-950 ring-emerald-200/70'
                        : 'bg-gradient-to-br from-rose-400 to-rose-600 text-white ring-rose-200/70'
                  }`}
                >
                  {r.sum}
                </span>
              ))}
            </div>
          )}

          {showHistory && visibleDiceBets.length > 0 && (
            <div className="mt-2.5 space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
              {visibleDiceBets.slice(0, 10).map((b) => {
                const pick = colorToDiceChoice(b.selectionValue);
                const decoded = resolveDice(b);
                const won = b.status === 'won';
                const pickText =
                  pick === 'down' ? '2–6' : pick === 'seven' ? '7' : '8–12';
                return (
                  <div
                    key={b.betId}
                    className="rounded-xl bg-white/8 ring-1 ring-white/10 px-3 py-2 flex items-center justify-between text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded-md font-black uppercase text-[10px] ${
                          pick === 'seven'
                            ? 'bg-amber-400/20 text-amber-200'
                            : pick === 'up'
                              ? 'bg-emerald-400/20 text-emerald-200'
                              : 'bg-rose-400/25 text-rose-200'
                        }`}
                      >
                        {pickText}
                      </span>
                      <span className="text-slate-200 truncate">
                        {decoded.die1}+{decoded.die2}=<strong className="text-white">{decoded.sum}</strong> · ₹{b.totalAmount.toFixed(0)}
                      </span>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-extrabold shrink-0 ${
                        won ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {won ? `+₹${b.payout.toFixed(2)}` : 'Lost'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </FullscreenGameShell>
  );
}
