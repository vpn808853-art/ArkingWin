import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Crown,
  History,
  Sparkles,
  Star,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  calculateCoinTossWin,
  COIN_MODE,
  CoinFlipResult,
  CoinSide,
  colorToCoinSide,
  MAX_COIN_BET,
  MIN_COIN_BET,
  numberToCoinSide,
  playCoinTossFlip,
} from '../services/coinTossService';
import { BetOrder, ToastKind } from '../types/game';
import { FullscreenGameShell } from './FullscreenGameShell';

interface CoinTossGameProps {
  uid: string | null;
  balance: number;
  serviceFeePercent: number;
  bets: BetOrder[];
  onClose: () => void;
  onRecharge: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

const QUICK_AMOUNTS = [10, 50, 100, 500];

export function CoinTossGame({
  uid,
  balance,
  serviceFeePercent,
  bets,
  onClose,
  onRecharge,
  onToast,
}: CoinTossGameProps) {
  const [selectedSide, setSelectedSide] = useState<CoinSide>('head');
  const [amountInput, setAmountInput] = useState<string>('50');
  const [isFlipping, setIsFlipping] = useState(false);
  const [coinRotation, setCoinRotation] = useState(0);
  const [lastResult, setLastResult] = useState<CoinFlipResult | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const preRollIdsRef = useRef<Set<string> | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const parsedAmount = useMemo(() => {
    const num = Number(amountInput);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.floor(num * 100) / 100;
  }, [amountInput]);

  const { fee, potentialWin } = useMemo(
    () => calculateCoinTossWin(parsedAmount, serviceFeePercent),
    [parsedAmount, serviceFeePercent]
  );

  const coinBets = useMemo(
    () => bets.filter((b) => b.mode === COIN_MODE),
    [bets]
  );

  const visibleCoinBets = useMemo(
    () =>
      isFlipping && preRollIdsRef.current
        ? coinBets.filter((b) => preRollIdsRef.current?.has(b.betId))
        : coinBets,
    [coinBets, isFlipping]
  );

  const recentChips = useMemo(() => {
    return visibleCoinBets
      .filter((b) => typeof b.winningNumber === 'number')
      .slice(0, 12)
      .map((b) => ({
        id: b.betId,
        side: numberToCoinSide(b.winningNumber),
        won: b.status === 'won',
      }));
  }, [visibleCoinBets]);

  const insufficientBalance = parsedAmount > 0 && parsedAmount > balance;
  const isAmountInvalid =
    parsedAmount < MIN_COIN_BET || parsedAmount > MAX_COIN_BET;

  const handleFlip = async () => {
    if (isFlipping) return;

    if (parsedAmount < MIN_COIN_BET) {
      onToast('warning', `Minimum ₹${MIN_COIN_BET} chuno`, 'Paisa khelne ke liye kam se kam ₹10 daalein.');
      return;
    }
    if (parsedAmount > MAX_COIN_BET) {
      onToast(
        'warning',
        `Maximum ₹${MAX_COIN_BET.toLocaleString('en-IN')}`,
        'Ek flip mein isse zyada nahi laga sakte.'
      );
      return;
    }
    if (balance < parsedAmount) {
      onToast('warning', 'Balance kam hai', 'Pehle Recharge karke wallet mein paisa add karein.');
      onRecharge();
      return;
    }

    preRollIdsRef.current = new Set(coinBets.map((b) => b.betId));
    setIsFlipping(true);
    setLastResult(null);

    try {
      const result = await playCoinTossFlip({
        uid,
        pick: selectedSide,
        amount: parsedAmount,
        feePercent: serviceFeePercent,
      });

      setCoinRotation((prev) => {
        const currentMod = ((prev % 360) + 360) % 360;
        const targetMod = result.outcome === 'head' ? 0 : 180;
        const delta = (targetMod - currentMod + 360) % 360;
        return prev + 360 * 5 + delta;
      });

      timerRef.current = window.setTimeout(() => {
        preRollIdsRef.current = null;
        setIsFlipping(false);
        setLastResult(result);
        if (result.won) {
          onToast(
            'success',
            `🎉 You Won ₹${result.payout.toFixed(2)}!`,
            `Coin aaya ${result.outcome.toUpperCase()} — 2x Double credited!`
          );
        } else {
          onToast(
            'info',
            `Coin aaya ${result.outcome.toUpperCase()}`,
            `Koi baat nahi, agli baar phir try karein!`
          );
        }
      }, 1350);
    } catch (err) {
      preRollIdsRef.current = null;
      setIsFlipping(false);
      onToast(
        'error',
        'Flip nahi ho paya',
        err instanceof Error ? err.message : 'Thodi der baad try karein.'
      );
    }
  };

  return (
    <FullscreenGameShell
      title="Head / Tail · Coin Toss"
      subtitle="Instant 2.0× Double Game"
      themeClass="bg-gradient-to-br from-[#07111F] via-[#0D2133] to-[#082E2B]"
      balance={balance}
      onClose={onClose}
      onRecharge={onRecharge}
    >
      {/* Super simple 3-step visual guide */}
      <div className="grid grid-cols-3 gap-1.5 text-[10px] sm:text-[11px]">
        <div className="rounded-xl bg-white/8 ring-1 ring-white/10 px-2 py-1.5 text-center font-semibold text-slate-200">
          <span className="text-amber-300 font-extrabold">1.</span> Paisa chuno
        </div>
        <div className="rounded-xl bg-white/8 ring-1 ring-white/10 px-2 py-1.5 text-center font-semibold text-slate-200">
          <span className="text-amber-300 font-extrabold">2.</span> Head ya Tail
        </div>
        <div className="rounded-xl bg-white/8 ring-1 ring-white/10 px-2 py-1.5 text-center font-semibold text-emerald-200">
          <span className="text-emerald-300 font-extrabold">3.</span> Jeeto 2×!
        </div>
      </div>

      {/* 3D Spinning Coin Stage (expands generously in full screen) */}
      <div className="relative overflow-hidden rounded-3xl bg-black/28 ring-1 ring-white/12 p-5 sm:p-7 flex-1 min-h-[210px] flex flex-col items-center justify-center shadow-[inset_0_3px_16px_rgba(0,0,0,0.45)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full bg-amber-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-emerald-400/20 blur-3xl"
        />

        <div className="relative z-10 w-36 h-36 sm:w-44 sm:h-44 [perspective:900px] flex items-center justify-center">
          <div
            className="relative w-32 h-32 sm:w-40 sm:h-40 [transform-style:preserve-3d] transition-transform duration-[1300ms] ease-[cubic-bezier(0.18,0.89,0.22,1.02)]"
            style={{ transform: `rotateY(${coinRotation}deg)` }}
          >
            {/* HEAD face (Front - Gold Crown) */}
            <div className="absolute inset-0 rounded-full [backface-visibility:hidden] bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-500 border-[5px] border-amber-100/90 shadow-[0_16px_34px_-6px_rgba(245,158,11,0.72),inset_0_5px_12px_rgba(255,255,255,0.75),inset_0_-5px_12px_rgba(180,83,9,0.55)] flex flex-col items-center justify-center text-slate-950">
              <Crown className="w-11 h-11 sm:w-14 sm:h-14 drop-shadow-xs" strokeWidth={2.3} />
              <span className="text-base sm:text-lg font-black tracking-wider mt-0.5">
                HEAD
              </span>
              <span className="text-[10px] font-extrabold opacity-75 leading-none">
                ₹ 2X
              </span>
            </div>

            {/* TAIL face (Back - Emerald Star) */}
            <div className="absolute inset-0 rounded-full [backface-visibility:hidden] [transform:rotateY(180deg)] bg-gradient-to-br from-emerald-200 via-emerald-400 to-teal-600 border-[5px] border-emerald-100/90 shadow-[0_16px_34px_-6px_rgba(16,185,129,0.68),inset_0_5px_12px_rgba(255,255,255,0.65),inset_0_-5px_12px_rgba(6,95,70,0.6)] flex flex-col items-center justify-center text-slate-950">
              <Star className="w-11 h-11 sm:w-14 sm:h-14 fill-slate-950/15 drop-shadow-xs" strokeWidth={2.3} />
              <span className="text-base sm:text-lg font-black tracking-wider mt-0.5">
                TAIL
              </span>
              <span className="text-[10px] font-extrabold opacity-75 leading-none">
                ₹ 2X
              </span>
            </div>
          </div>
        </div>

        {/* Live Status / Result Banner */}
        <div className="relative z-10 mt-5 min-h-[44px] w-full flex items-center justify-center">
          {isFlipping ? (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400/20 ring-1 ring-amber-300/40 text-amber-200 text-xs font-extrabold animate-pulse">
              <Sparkles className="w-4 h-4" />
              <span>Sikka ghoom raha hai...</span>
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
                  {lastResult.won
                    ? `JEET GAYE! (${lastResult.outcome.toUpperCase()})`
                    : `Coin aaya ${lastResult.outcome.toUpperCase()} — Try again`}
                </span>
              </div>
              <span className="font-mono tabular-nums shrink-0">
                {lastResult.won
                  ? `+₹${lastResult.payout.toFixed(2)}`
                  : `-₹${lastResult.bet.totalAmount.toFixed(0)}`}
              </span>
            </div>
          ) : (
            <p className="text-xs text-slate-300 font-semibold text-center">
              Head ya Tail chuno aur <span className="text-emerald-300 font-extrabold">Flip Coin</span> dabao
            </p>
          )}
        </div>
      </div>

      {/* Controls Dock */}
      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 sm:p-4 space-y-3 backdrop-blur-xs">
        {/* Pick HEAD or TAIL */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isFlipping}
            onClick={() => setSelectedSide('head')}
            className={`min-h-[58px] rounded-2xl px-3 py-2 flex items-center justify-center gap-2.5 font-extrabold transition-all cursor-pointer select-none ${
              selectedSide === 'head'
                ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 border-b-[4px] border-amber-700 shadow-[0_8px_18px_-4px_rgba(245,158,11,0.55),inset_0_2px_0_rgba(255,255,255,0.65)] -translate-y-[1px]'
                : 'bg-white/10 hover:bg-white/15 text-amber-100 border-b-[4px] border-black/40 ring-1 ring-white/12'
            } active:translate-y-[2px] active:border-b-[1px] disabled:opacity-60`}
          >
            <Crown className="w-5 h-5 shrink-0" />
            <div className="text-left leading-tight">
              <p className="text-sm font-black">HEAD</p>
              <p className="text-[10px] font-bold opacity-80">Crown · 2x</p>
            </div>
          </button>

          <button
            type="button"
            disabled={isFlipping}
            onClick={() => setSelectedSide('tail')}
            className={`min-h-[58px] rounded-2xl px-3 py-2 flex items-center justify-center gap-2.5 font-extrabold transition-all cursor-pointer select-none ${
              selectedSide === 'tail'
                ? 'bg-gradient-to-b from-emerald-300 via-emerald-400 to-teal-500 text-slate-950 border-b-[4px] border-teal-800 shadow-[0_8px_18px_-4px_rgba(16,185,129,0.55),inset_0_2px_0_rgba(255,255,255,0.65)] -translate-y-[1px]'
                : 'bg-white/10 hover:bg-white/15 text-emerald-100 border-b-[4px] border-black/40 ring-1 ring-white/12'
            } active:translate-y-[2px] active:border-b-[1px] disabled:opacity-60`}
          >
            <Star className="w-5 h-5 shrink-0" />
            <div className="text-left leading-tight">
              <p className="text-sm font-black">TAIL</p>
              <p className="text-[10px] font-bold opacity-80">Star · 2x</p>
            </div>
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
                disabled={isFlipping}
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
              min={MIN_COIN_BET}
              max={MAX_COIN_BET}
              value={amountInput}
              disabled={isFlipping}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Enter amount"
              aria-label="Coin Toss bet amount in rupees"
              className="w-full min-h-[44px] pl-7 pr-3 rounded-xl bg-black/35 border border-white/15 focus:border-amber-400 focus:outline-none text-sm font-extrabold font-mono tabular-nums text-white placeholder:text-slate-400"
            />
          </div>

          <div className="rounded-xl bg-emerald-500/15 ring-1 ring-emerald-400/35 px-3 py-1.5 text-right shrink-0 min-w-[118px]">
            <p className="text-[10px] font-semibold text-emerald-200/90 leading-tight">
              Jeetne par milega
            </p>
            <p className="text-sm font-extrabold font-mono tabular-nums text-emerald-300 leading-tight mt-0.5">
              ₹{potentialWin.toFixed(2)}
            </p>
          </div>
        </div>

        {parsedAmount >= MIN_COIN_BET && serviceFeePercent > 0 && (
          <p className="text-[10px] text-slate-300/75 text-right">
            Min ₹{MIN_COIN_BET} · Fee ({serviceFeePercent}%): ₹{fee.toFixed(2)} · 2× net stake
          </p>
        )}

        {/* Main 3D Flip Button */}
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
            disabled={isFlipping || isAmountInvalid}
            onClick={handleFlip}
            className="w-full min-h-[52px] rounded-2xl bg-gradient-to-b from-emerald-400 via-emerald-500 to-teal-600 hover:brightness-105 text-slate-950 font-black text-sm border-b-[4px] border-teal-900 shadow-[0_10px_22px_-6px_rgba(16,185,129,0.55),inset_0_2px_0_rgba(255,255,255,0.55)] active:translate-y-[2px] active:border-b-[1px] transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Coins className="w-4 h-4" />
            <span>
              {isFlipping
                ? 'Sikka Uchhal Raha Hai...'
                : `Flip Coin · ${selectedSide.toUpperCase()} · ₹${parsedAmount || 0}`}
            </span>
          </button>
        )}

        {/* Last Results + History */}
        <div className="pt-2.5 border-t border-white/10">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
              <History className="w-3.5 h-3.5 text-amber-300" />
              <span>{recentChips.length > 0 ? 'Last Results' : 'No flips yet'}</span>
            </div>
            {visibleCoinBets.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-4 cursor-pointer"
              >
                {showHistory ? 'Hide History' : `My Flips (${visibleCoinBets.length})`}
              </button>
            )}
          </div>

          {recentChips.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {recentChips.map((chip) => (
                <span
                  key={chip.id}
                  title={chip.side === 'head' ? 'Head' : 'Tail'}
                  className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-black shadow-xs ring-1 ${
                    chip.side === 'head'
                      ? 'bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 ring-amber-200/70'
                      : 'bg-gradient-to-br from-emerald-300 to-teal-600 text-slate-950 ring-emerald-200/70'
                  }`}
                >
                  {chip.side === 'head' ? 'H' : 'T'}
                </span>
              ))}
            </div>
          )}

          {showHistory && visibleCoinBets.length > 0 && (
            <div className="mt-2.5 space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
              {visibleCoinBets.slice(0, 10).map((b) => {
                const pick = colorToCoinSide(b.selectionValue);
                const out = numberToCoinSide(b.winningNumber);
                const won = b.status === 'won';
                return (
                  <div
                    key={b.betId}
                    className="rounded-xl bg-white/8 ring-1 ring-white/10 px-3 py-2 flex items-center justify-between text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded-md font-black uppercase text-[10px] ${
                          pick === 'head'
                            ? 'bg-amber-400/20 text-amber-200'
                            : 'bg-emerald-400/20 text-emerald-200'
                        }`}
                      >
                        {pick}
                      </span>
                      <span className="text-slate-200 truncate">
                        Coin: <strong className="text-white uppercase">{out}</strong> · ₹{b.totalAmount.toFixed(0)}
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
