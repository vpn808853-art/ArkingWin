import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bomb,
  CheckCircle2,
  Gem,
  Hand,
  Rocket,
  Scissors,
  Shield,
  Sparkles,
  Wallet,
  XCircle,
} from 'lucide-react';
import { FullscreenGameShell } from '../../FullscreenGameShell';
import { ARCADE_GAME_MAP, getArcadeSlugFromBetId } from '../../../services/instantGameCatalog';
import {
  calculateArcadeFee,
  calculateCappedPayout,
  cryptoRandomFloat,
  cryptoRandomInt,
  debitArcadeStake,
  PendingArcadeBet,
  playGameTone,
  playInstantArcadeRound,
  settleArcadeStake,
} from '../../../services/instantGameService';
import { ArcadeHistoryBar, ArcadeStakePanel } from '../InstantGameControls';
import type { ArcadeGameProps } from './CardAndChanceGames';

function useSlugBets(bets: ArcadeGameProps['bets'], slug: string) {
  return useMemo(
    () => bets.filter((b) => getArcadeSlugFromBetId(b.betId) === slug),
    [bets, slug]
  );
}

// =========================================================================
// 6) SKY ROCKET (CRASH) — Up to 9.0x
// =========================================================================
function sampleCrashPoint(): number {
  const u = cryptoRandomFloat();
  if (u < 0.08) return 1.0; // instant crash 8%
  const raw = 0.96 / (1 - Math.min(u, 0.99));
  return Math.min(9.0, Math.max(1.05, Math.round(raw * 100) / 100));
}

export function SkyRocketGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.aviator;
  const [amountInput, setAmountInput] = useState('50');
  const [autoCashout, setAutoCashout] = useState<number>(2.0);
  const [phase, setPhase] = useState<'idle' | 'flying' | 'cashed' | 'crashed'>('idle');
  const [mult, setMult] = useState(1.0);
  const [crashAt, setCrashAt] = useState<number | null>(null);
  const [lastPayout, setLastPayout] = useState(0);
  const pendingRef = useRef<PendingArcadeBet | null>(null);
  const crashPointRef = useRef<number>(2.0);
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const settledRef = useRef(false);
  const gameBets = useSlugBets(props.bets, 'aviator');

  const stopLoop = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => () => stopLoop(), []);

  const finalizeRound = async (won: boolean, exitMult: number) => {
    if (settledRef.current) return;
    settledRef.current = true;
    stopLoop();
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;

    const payout = won
      ? calculateCappedPayout(pending.bet.totalAmount, pending.bet.deliveryAmount, exitMult)
      : 0;
    setPhase(won ? 'cashed' : 'crashed');
    setMult(exitMult);
    setCrashAt(crashPointRef.current);
    setLastPayout(payout);
    playGameTone(won ? 'cashout' : 'lose');

    try {
      await settleArcadeStake({
        pending,
        slug: 'aviator',
        won,
        payout,
        winningNumber: Math.min(9, Math.floor(exitMult)),
        resultDescription: won
          ? `Cashed ${exitMult.toFixed(2)}x +₹${payout.toFixed(2)}`
          : `Crashed @ ${crashPointRef.current.toFixed(2)}x`,
      });
      if (won) {
        props.onToast('success', `Rocket Cashout ${exitMult.toFixed(2)}×!`, `+₹${payout.toFixed(2)} added`);
      } else {
        props.onToast('info', `Blast @ ${crashPointRef.current.toFixed(2)}×`, 'Agli baar jaldi Cash Out karein!');
      }
    } catch (err) {
      props.onToast('error', 'Settlement warning', err instanceof Error ? err.message : undefined);
    }
  };

  const handleStart = async () => {
    if (phase === 'flying') return;
    const amt = Number(amountInput);
    settledRef.current = false;
    setLastPayout(0);
    setCrashAt(null);
    setMult(1.0);
    playGameTone('tap');

    try {
      const targetCrash = sampleCrashPoint();
      crashPointRef.current = targetCrash;
      const pending = await debitArcadeStake({
        uid: props.uid,
        slug: 'aviator',
        selectionValue: `AUTO:${autoCashout}x`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        description: `Rocket ₹${amt} (Auto ${autoCashout}x)`,
      });
      pendingRef.current = pending;
      setPhase('flying');
      startTimeRef.current = performance.now();

      const tick = (now: number) => {
        if (settledRef.current) return;
        const elapsedSec = (now - startTimeRef.current) / 1000;
        const cur = Math.min(9.0, Math.round(Math.pow(1.42, elapsedSec) * 100) / 100);
        setMult(cur);

        if (cur >= crashPointRef.current) {
          void finalizeRound(false, crashPointRef.current);
          return;
        }
        if (cur >= autoCashout) {
          void finalizeRound(true, autoCashout);
          return;
        }
        if (cur >= 9.0) {
          void finalizeRound(true, 9.0);
          return;
        }
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    } catch (err) {
      props.onToast('error', 'Launch failed', err instanceof Error ? err.message : undefined);
    }
  };

  const progress = Math.min(1, (mult - 1) / 8);
  const rx = 20 + progress * 240;
  const ry = 148 - Math.pow(progress, 0.72) * 116;

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Blast hone se pehle Cash Out! · Max 9.0×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="relative overflow-hidden rounded-3xl bg-black/40 ring-1 ring-white/12 p-4 flex-1 min-h-[250px] flex flex-col justify-between">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 z-10">
          <span>Auto Cashout: {autoCashout.toFixed(1)}×</span>
          <span className="font-mono text-amber-300">Cap 9.00×</span>
        </div>

        <svg viewBox="0 0 300 170" className="w-full h-44 sm:h-52">
          <defs>
            <linearGradient id="rocketArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={phase === 'crashed' ? '#F43F5E' : '#F97316'} stopOpacity="0.4" />
              <stop offset="100%" stopColor="#090F1E" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`M20,150 Q${20 + (rx - 20) * 0.6},148 ${rx},${ry} L${rx},150 Z`} fill="url(#rocketArea)" />
          <path
            d={`M20,150 Q${20 + (rx - 20) * 0.6},148 ${rx},${ry}`}
            fill="none"
            stroke={phase === 'crashed' ? '#F43F5E' : phase === 'cashed' ? '#10B981' : '#FB923C'}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <g transform={`translate(${rx - 12}, ${ry - 14})`}>
            <circle cx="12" cy="12" r="14" fill={phase === 'crashed' ? 'rgba(244,63,94,0.35)' : 'rgba(251,146,60,0.35)'} />
            <text x="12" y="17" textAnchor="middle" fontSize="16">
              {phase === 'crashed' ? '💥' : '🚀'}
            </text>
          </g>
        </svg>

        <div className="text-center z-10 -mt-10 pb-2">
          <p
            className={`text-4xl sm:text-5xl font-black font-mono tabular-nums drop-shadow-lg ${
              phase === 'crashed'
                ? 'text-rose-400'
                : phase === 'cashed'
                  ? 'text-emerald-300'
                  : 'text-white'
            }`}
          >
            {mult.toFixed(2)}×
          </p>
          <p className="text-xs font-extrabold mt-1 min-h-[18px] text-slate-200">
            {phase === 'flying'
              ? 'Rocket upar ja raha hai — tap CASH OUT!'
              : phase === 'cashed'
                ? `Cashed out! Won +₹${lastPayout.toFixed(2)} (Blast was ${crashAt?.toFixed(2)}×)`
                : phase === 'crashed'
                  ? `Crashed @ ${crashAt?.toFixed(2)}× — Try again!`
                  : 'Stake aur Auto Cashout chuno aur LAUNCH dabao'}
          </p>
        </div>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-4 gap-1.5">
          {[1.5, 2.0, 3.0, 5.0].map((v) => (
            <button
              key={v}
              type="button"
              disabled={phase === 'flying'}
              onClick={() => setAutoCashout(v)}
              className={`min-h-[34px] rounded-xl text-[11px] font-black font-mono cursor-pointer ${
                autoCashout === v
                  ? 'bg-orange-400 text-slate-950'
                  : 'bg-white/10 text-slate-200'
              }`}
            >
              Auto {v}×
            </button>
          ))}
        </div>

        {phase === 'flying' ? (
          <button
            type="button"
            onClick={() => void finalizeRound(true, mult)}
            className="w-full min-h-[54px] rounded-2xl bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 font-black text-base border-b-[4px] border-teal-900 active:translate-y-[2px] cursor-pointer flex items-center justify-center gap-2 shadow-[0_10px_24px_-6px_rgba(16,185,129,0.7)]"
          >
            <Wallet className="w-5 h-5" />
            <span>
              CASH OUT @ {mult.toFixed(2)}× (₹
              {pendingRef.current
                ? calculateCappedPayout(
                    pendingRef.current.bet.totalAmount,
                    pendingRef.current.bet.deliveryAmount,
                    mult
                  ).toFixed(2)
                : '0.00'}
              )
            </span>
          </button>
        ) : (
          <ArcadeStakePanel
            amountInput={amountInput}
            onAmountChange={setAmountInput}
            balance={props.balance}
            serviceFeePercent={props.serviceFeePercent}
            multiplier={autoCashout}
            winLabel={`Auto Win (${autoCashout}×)`}
            disabled={false}
            onRecharge={props.onRecharge}
            onAction={handleStart}
            ctaIcon={<Rocket className="w-4 h-4" />}
            ctaLabel={`Launch Rocket · ₹${Number(amountInput) || 0}`}
            ctaClass="bg-gradient-to-b from-orange-400 to-rose-600 text-white border-b-rose-950"
          />
        )}

        <ArcadeHistoryBar
          bets={phase === 'flying' ? gameBets.slice(1) : gameBets}
          formatPick={(v) => v.replace('AUTO:', 'Auto ')}
        />
      </div>
    </FullscreenGameShell>
  );
}

// =========================================================================
// 7) GOLD MINES (3x3 Grid: 2 Bombs, 7 Diamonds, Max 8.5x)
// =========================================================================
const MINE_MULTS = [1.0, 1.25, 1.65, 2.2, 3.1, 4.5, 6.4, 8.5];

export function GoldMinesGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.mines;
  const [amountInput, setAmountInput] = useState('50');
  const [status, setStatus] = useState<'idle' | 'playing' | 'won' | 'lost'>('idle');
  const [revealed, setRevealed] = useState<number[]>([]);
  const [bombs, setBombs] = useState<number[]>([]);
  const [pending, setPending] = useState<PendingArcadeBet | null>(null);
  const [lastPayout, setLastPayout] = useState(0);
  const busyRef = useRef(false);
  const gameBets = useSlugBets(props.bets, 'mines');

  const safeCount = revealed.filter((i) => !bombs.includes(i)).length;
  const currentMult = MINE_MULTS[Math.min(MINE_MULTS.length - 1, safeCount)];
  const nextMult = MINE_MULTS[Math.min(MINE_MULTS.length - 1, safeCount + 1)];

  const startMines = async () => {
    if (status === 'playing' || busyRef.current) return;
    busyRef.current = true;
    const amt = Number(amountInput);
    const chosen: number[] = [];
    while (chosen.length < 2) {
      const idx = cryptoRandomInt(9);
      if (!chosen.includes(idx)) chosen.push(idx);
    }
    playGameTone('tap');
    try {
      const p = await debitArcadeStake({
        uid: props.uid,
        slug: 'mines',
        selectionValue: 'MINES:2B',
        amount: amt,
        feePercent: props.serviceFeePercent,
        description: `Gold Mines ₹${amt}`,
      });
      setBombs(chosen);
      setRevealed([]);
      setPending(p);
      setLastPayout(0);
      setStatus('playing');
    } catch (err) {
      props.onToast('error', 'Start failed', err instanceof Error ? err.message : undefined);
    } finally {
      busyRef.current = false;
    }
  };

  const finishMines = async (won: boolean, exitMult: number, finalRevealed: number[]) => {
    if (!pending || busyRef.current) return;
    busyRef.current = true;
    const payout = won
      ? calculateCappedPayout(pending.bet.totalAmount, pending.bet.deliveryAmount, exitMult)
      : 0;
    setRevealed(finalRevealed);
    setStatus(won ? 'won' : 'lost');
    setLastPayout(payout);
    setPending(null);
    playGameTone(won ? 'cashout' : 'lose');
    try {
      await settleArcadeStake({
        pending,
        slug: 'mines',
        won,
        payout,
        winningNumber: Math.min(9, safeCount),
        resultDescription: won ? `Cashed ${exitMult}x +₹${payout.toFixed(2)}` : 'Hit Bomb',
      });
      if (won) props.onToast('success', `Mines Win ${exitMult}×! +₹${payout.toFixed(2)}`);
      else props.onToast('info', 'Bomb phat gaya! Agli baar pehle Cash Out karein.');
    } catch (err) {
      props.onToast('error', 'Settlement warning', err instanceof Error ? err.message : undefined);
    } finally {
      busyRef.current = false;
    }
  };

  const tapTile = (idx: number) => {
    if (status !== 'playing' || revealed.includes(idx) || busyRef.current) return;
    if (bombs.includes(idx)) {
      void finishMines(false, 0, [...revealed, idx]);
      return;
    }
    const nextRev = [...revealed, idx];
    setRevealed(nextRev);
    playGameTone('tap');
    if (nextRev.length >= 7) {
      void finishMines(true, 8.5, nextRev);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="7 Diamonds · 2 Hidden Bombs · Max 8.5×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-4 flex-1 min-h-[270px] flex flex-col items-center justify-center gap-3">
        <div className="flex items-center justify-between w-full max-w-[270px] text-xs font-extrabold">
          <span className="text-amber-300 font-mono">
            {status === 'playing' ? `Now: ${currentMult.toFixed(2)}×` : 'Max: 8.50×'}
          </span>
          <span className="text-emerald-300 font-mono">
            {status === 'playing' ? `Next: ${nextMult.toFixed(2)}×` : '2 Bombs Hidden'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 w-full max-w-[270px]">
          {Array.from({ length: 9 }).map((_, idx) => {
            const isOpen = revealed.includes(idx) || status === 'won' || status === 'lost';
            const isBomb = bombs.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={status !== 'playing' || revealed.includes(idx)}
                onClick={() => tapTile(idx)}
                className={`aspect-square rounded-2xl flex items-center justify-center border-b-[4px] transition-all cursor-pointer active:translate-y-[2px] active:border-b-[1px] ${
                  !isOpen
                    ? 'bg-gradient-to-b from-emerald-700 to-teal-900 border-b-emerald-950 ring-1 ring-white/15 hover:brightness-110'
                    : isBomb
                      ? 'bg-gradient-to-b from-rose-500 to-red-700 border-b-red-950 text-white'
                      : 'bg-gradient-to-b from-amber-300 to-orange-500 border-b-amber-800 text-slate-950'
                }`}
              >
                {!isOpen ? (
                  <Sparkles className="w-5 h-5 text-emerald-200/50" />
                ) : isBomb ? (
                  <Bomb className="w-7 h-7" />
                ) : (
                  <Gem className="w-7 h-7" />
                )}
              </button>
            );
          })}
        </div>

        <p className="text-xs font-extrabold text-center min-h-[20px] text-slate-200">
          {status === 'playing'
            ? safeCount > 0
              ? `${safeCount} Diamond mile! Cash Out ya agla kholo`
              : 'Koi bhi tile tap karo'
            : status === 'won'
              ? `JEET GAYE! +₹${lastPayout.toFixed(2)}`
              : status === 'lost'
                ? 'Bomb mil gaya — Dobara khele!'
                : 'Start dabao aur diamonds dhoondo'}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        {status === 'playing' ? (
          <button
            type="button"
            disabled={safeCount === 0}
            onClick={() => void finishMines(true, currentMult, revealed)}
            className="w-full min-h-[52px] rounded-2xl bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 font-black text-sm border-b-[4px] border-amber-800 cursor-pointer disabled:opacity-50"
          >
            {safeCount === 0
              ? 'Kam se kam 1 tile kholo...'
              : `CASH OUT ${currentMult.toFixed(2)}× (₹${
                  pending
                    ? calculateCappedPayout(
                        pending.bet.totalAmount,
                        pending.bet.deliveryAmount,
                        currentMult
                      ).toFixed(2)
                    : '0.00'
                })`}
          </button>
        ) : (
          <ArcadeStakePanel
            amountInput={amountInput}
            onAmountChange={setAmountInput}
            balance={props.balance}
            serviceFeePercent={props.serviceFeePercent}
            multiplier={8.5}
            winLabel="Max Win (8.5×)"
            disabled={false}
            onRecharge={props.onRecharge}
            onAction={startMines}
            ctaIcon={<Gem className="w-4 h-4" />}
            ctaLabel={`Start Mines · ₹${Number(amountInput) || 0}`}
            ctaClass="bg-gradient-to-b from-amber-300 to-yellow-500 text-slate-950 border-b-amber-800"
          />
        )}
        <ArcadeHistoryBar bets={status === 'playing' ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// =========================================================================
// 8) ROCK PAPER SCISSORS (Win 2x / Tie = 100% Refund)
// =========================================================================
type RpsMove = 'rock' | 'paper' | 'scissors';
const RPS_EMOJI: Record<RpsMove, string> = { rock: '🪨', paper: '📄', scissors: '✂️' };

function rpsOutcome(p: RpsMove, c: RpsMove): 'win' | 'tie' | 'lose' {
  if (p === c) return 'tie';
  if (
    (p === 'rock' && c === 'scissors') ||
    (p === 'paper' && c === 'rock') ||
    (p === 'scissors' && c === 'paper')
  ) {
    return 'win';
  }
  return 'lose';
}

export function RockPaperScissorsGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.rps;
  const [pick, setPick] = useState<RpsMove>('rock');
  const [amountInput, setAmountInput] = useState('50');
  const [playing, setPlaying] = useState(false);
  const [cpuMove, setCpuMove] = useState<RpsMove | null>(null);
  const [result, setResult] = useState<{ outcome: 'win' | 'tie' | 'lose'; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'rps');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const handlePlay = async () => {
    if (playing) return;
    const amt = Number(amountInput);
    const moves: RpsMove[] = ['rock', 'paper', 'scissors'];
    const cpu = moves[cryptoRandomInt(3)];
    const out = rpsOutcome(pick, cpu);
    const isWinOrTie = out === 'win' || out === 'tie';

    setPlaying(true);
    setCpuMove(null);
    setResult(null);
    playGameTone('tap');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'rps',
        selectionValue: `${pick.toUpperCase()}:${out.toUpperCase()}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `${pick} vs cpu`,
        won: isWinOrTie,
        multiplier: out === 'win' ? 2.0 : out === 'tie' ? 1.0 : 0,
        isRefund: out === 'tie',
        winningNumber: moves.indexOf(cpu),
        resultDescription: `${pick} vs ${cpu} = ${out.toUpperCase()}`,
      });
      timerRef.current = window.setTimeout(() => {
        setCpuMove(cpu);
        setPlaying(false);
        setResult({ outcome: out, payout: round.payout, stake: amt });
        playGameTone(out === 'win' ? 'win' : out === 'tie' ? 'tap' : 'lose');
        if (out === 'win') props.onToast('success', `You Won! +₹${round.payout.toFixed(2)}`);
        else if (out === 'tie') props.onToast('info', 'Tie! 100% paisa refund ho gaya');
        else props.onToast('info', `CPU chose ${cpu.toUpperCase()} — Try again!`);
      }, 650);
    } catch (err) {
      setPlaying(false);
      props.onToast('error', 'Play failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Win = 2.0× · Tie = 100% Refund!"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-5 flex-1 min-h-[240px] flex flex-col items-center justify-center gap-5">
        <div className="flex items-center justify-center gap-8">
          <div className="flex flex-col items-center gap-2">
            <span className="text-[10px] font-extrabold text-sky-300 uppercase">YOU</span>
            <div className="w-24 h-24 rounded-3xl bg-sky-500/20 ring-2 ring-sky-400/50 flex items-center justify-center text-5xl">
              {RPS_EMOJI[pick]}
            </div>
          </div>
          <span className="text-lg font-black text-slate-400">VS</span>
          <div className="flex flex-col items-center gap-2">
            <span className="text-[10px] font-extrabold text-rose-300 uppercase">BOT</span>
            <div className={`w-24 h-24 rounded-3xl bg-white/10 ring-2 ring-white/20 flex items-center justify-center text-5xl ${playing ? 'animate-bounce' : ''}`}>
              {playing || !cpuMove ? '❓' : RPS_EMOJI[cpuMove]}
            </div>
          </div>
        </div>

        <div className="w-full min-h-[42px] flex items-center justify-center">
          {result ? (
            <div
              className={`w-full rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs sm:text-sm font-extrabold ring-1 ${
                result.outcome === 'win'
                  ? 'bg-emerald-500/25 ring-emerald-400/50 text-emerald-100'
                  : result.outcome === 'tie'
                    ? 'bg-amber-400/20 ring-amber-300/50 text-amber-100'
                    : 'bg-rose-500/20 ring-rose-400/45 text-rose-100'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {result.outcome === 'win' ? <CheckCircle2 className="w-4 h-4" /> : result.outcome === 'tie' ? <Shield className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {result.outcome === 'win' ? 'JEET GAYE!' : result.outcome === 'tie' ? 'TIE — Full Refund' : 'BOT Won'}
              </span>
              <span className="font-mono">
                {result.outcome === 'lose' ? `-₹${result.stake.toFixed(0)}` : `+₹${result.payout.toFixed(2)}`}
              </span>
            </div>
          ) : (
            <p className="text-xs text-slate-300 font-semibold">Apna move chuno aur Play dabao</p>
          )}
        </div>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'rock' as RpsMove, label: 'ROCK', Icon: Shield },
              { id: 'paper' as RpsMove, label: 'PAPER', Icon: Hand },
              { id: 'scissors' as RpsMove, label: 'SCISSORS', Icon: Scissors },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              disabled={playing}
              onClick={() => setPick(id)}
              className={`min-h-[60px] rounded-2xl border-b-[4px] flex flex-col items-center justify-center gap-1 cursor-pointer active:translate-y-[2px] ${
                pick === id
                  ? 'bg-gradient-to-b from-sky-300 to-indigo-500 text-slate-950 border-b-indigo-900'
                  : 'bg-white/10 text-white border-b-black/40 ring-1 ring-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[11px] font-black">{label}</span>
            </button>
          ))}
        </div>

        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={2}
          disabled={playing}
          onRecharge={props.onRecharge}
          onAction={handlePlay}
          ctaLabel={playing ? 'Playing...' : `Play · ${pick.toUpperCase()} · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-indigo-300 to-sky-500 text-slate-950 border-b-indigo-900"
        />

        <ArcadeHistoryBar bets={playing ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// =========================================================================
// 9) 3 CUPS · BALL FIND (2.8x)
// =========================================================================
export function ThreeCupsGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.cups;
  const [amountInput, setAmountInput] = useState('50');
  const [phase, setPhase] = useState<'idle' | 'shuffling' | 'pick' | 'revealed'>('idle');
  const [ballCup, setBallCup] = useState<number>(1);
  const [pickedCup, setPickedCup] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingArcadeBet | null>(null);
  const [wonAmt, setWonAmt] = useState(0);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'cups');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const startShuffle = async () => {
    if (phase === 'shuffling' || phase === 'pick') return;
    const amt = Number(amountInput);
    playGameTone('tap');
    try {
      const p = await debitArcadeStake({
        uid: props.uid,
        slug: 'cups',
        selectionValue: 'CUPS:2.8x',
        amount: amt,
        feePercent: props.serviceFeePercent,
        description: `3 Cups ₹${amt}`,
      });
      setPending(p);
      setPickedCup(null);
      setWonAmt(0);
      setBallCup(cryptoRandomInt(3));
      setPhase('shuffling');
      timerRef.current = window.setTimeout(() => {
        setPhase('pick');
      }, 950);
    } catch (err) {
      props.onToast('error', 'Start failed', err instanceof Error ? err.message : undefined);
    }
  };

  const chooseCup = async (cupIdx: number) => {
    if (phase !== 'pick' || !pending) return;
    const won = cupIdx === ballCup;
    const payout = won
      ? calculateCappedPayout(pending.bet.totalAmount, pending.bet.deliveryAmount, 2.8)
      : 0;
    setPickedCup(cupIdx);
    setWonAmt(payout);
    setPhase('revealed');
    playGameTone(won ? 'win' : 'lose');
    const curPending = pending;
    setPending(null);

    try {
      await settleArcadeStake({
        pending: curPending,
        slug: 'cups',
        won,
        payout,
        winningNumber: ballCup,
        resultDescription: won ? `Found ball in Cup ${cupIdx + 1}` : `Ball was in Cup ${ballCup + 1}`,
      });
      if (won) props.onToast('success', `Sahi Cup! +₹${payout.toFixed(2)}`);
      else props.onToast('info', `Ball Cup #${ballCup + 1} mein thi`);
    } catch (err) {
      props.onToast('error', 'Settlement warning', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Golden Ball dhoondo · 2.8× Payout"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-5 flex-1 min-h-[250px] flex flex-col items-center justify-center gap-6">
        <div className="grid grid-cols-3 gap-4 w-full max-w-[300px]">
          {[0, 1, 2].map((idx) => {
            const showBall = (phase === 'idle' || phase === 'revealed') && idx === ballCup;
            const isPicked = pickedCup === idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={phase !== 'pick'}
                onClick={() => void chooseCup(idx)}
                className={`relative h-32 rounded-2xl flex flex-col items-center justify-end pb-3 transition-all cursor-pointer ${
                  phase === 'pick' ? 'hover:scale-105 bg-white/8 ring-1 ring-amber-300/40' : 'bg-white/4'
                } ${phase === 'shuffling' ? 'animate-pulse' : ''}`}
              >
                {showBall && (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.8)] mb-1" />
                )}
                <div
                  className={`w-16 h-16 rounded-t-3xl rounded-b-lg bg-gradient-to-b from-amber-300 via-amber-500 to-orange-700 border-b-[5px] border-orange-950 shadow-lg flex items-center justify-center font-black text-slate-950 text-lg transition-transform duration-300 ${
                    phase === 'revealed' && (isPicked || idx === ballCup)
                      ? '-translate-y-8'
                      : phase === 'idle' && idx === ballCup
                        ? '-translate-y-6'
                        : 'translate-y-0'
                  }`}
                >
                  {idx + 1}
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-xs font-extrabold text-amber-100 text-center min-h-[20px]">
          {phase === 'shuffling'
            ? 'Cups mix ho rahe hain...'
            : phase === 'pick'
              ? 'Ab batao — Ball kis Cup mein hai? (1, 2, ya 3 tap karo)'
              : phase === 'revealed'
                ? wonAmt > 0
                  ? `BINGO! Sahi cup! +₹${wonAmt.toFixed(2)}`
                  : `Oh! Ball Cup #${ballCup + 1} mein thi`
                : 'Play dabao aur Golden Ball track karo'}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={2.8}
          disabled={phase === 'shuffling' || phase === 'pick'}
          onRecharge={props.onRecharge}
          onAction={startShuffle}
          ctaLabel={
            phase === 'shuffling'
              ? 'Shuffling...'
              : phase === 'pick'
                ? 'Upar koi Cup tap karo!'
                : `Shuffle Cups · ₹${Number(amountInput) || 0}`
          }
          ctaClass="bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 border-b-orange-950"
        />
        <ArcadeHistoryBar bets={phase === 'pick' || phase === 'shuffling' ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// =========================================================================
// 10) LUCKY 777 SLOTS (Max 9.0x Jackpot)
// =========================================================================
const SLOT_SYMBOLS = ['🍒', '🍋', '🔔', '⭐', '💎', '7️⃣'];

function evaluateSlots(r: [number, number, number]): { mult: number; label: string } {
  if (r[0] === r[1] && r[1] === r[2]) {
    if (r[0] === 5) return { mult: 9.0, label: 'JACKPOT 777!' };
    if (r[0] >= 3) return { mult: 6.0, label: 'MEGA TRIPLE!' };
    return { mult: 4.0, label: 'TRIPLE MATCH!' };
  }
  if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) {
    return { mult: 1.8, label: 'DOUBLE MATCH!' };
  }
  return { mult: 0, label: 'No match' };
}

export function LuckySlotsGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.slots;
  const [amountInput, setAmountInput] = useState('50');
  const [reels, setReels] = useState<[number, number, number]>([5, 5, 5]);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ mult: number; label: string; payout: number; stake: number } | null>(null);
  const intervalRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'slots');

  useEffect(() => () => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  const handleSpin = async () => {
    if (spinning) return;
    const amt = Number(amountInput);
    const finalReels: [number, number, number] = [
      cryptoRandomInt(SLOT_SYMBOLS.length),
      cryptoRandomInt(SLOT_SYMBOLS.length),
      cryptoRandomInt(SLOT_SYMBOLS.length),
    ];
    const evalRes = evaluateSlots(finalReels);
    const won = evalRes.mult > 0;

    setSpinning(true);
    setResult(null);
    playGameTone('tap');

    intervalRef.current = window.setInterval(() => {
      setReels([
        cryptoRandomInt(SLOT_SYMBOLS.length),
        cryptoRandomInt(SLOT_SYMBOLS.length),
        cryptoRandomInt(SLOT_SYMBOLS.length),
      ]);
    }, 85);

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'slots',
        selectionValue: `SLOTS:${evalRes.mult}x`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Slots ₹${amt}`,
        won,
        multiplier: evalRes.mult,
        winningNumber: finalReels[0],
        resultDescription: `${evalRes.label} (${evalRes.mult}x)`,
      });

      timerRef.current = window.setTimeout(() => {
        if (intervalRef.current) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        setReels(finalReels);
        setSpinning(false);
        setResult({ mult: evalRes.mult, label: evalRes.label, payout: round.payout, stake: amt });
        playGameTone(won ? 'win' : 'lose');
        if (won) props.onToast('success', `${evalRes.label} +₹${round.payout.toFixed(2)}`);
        else props.onToast('info', 'Match nahi hua — phir spin karein!');
      }, 1150);
    } catch (err) {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setSpinning(false);
      props.onToast('error', 'Spin failed', err instanceof Error ? err.message : undefined);
    }
  };

  const feeInfo = calculateArcadeFee(Number(amountInput) || 0, props.serviceFeePercent);
  void feeInfo;

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="2 Same 1.8× · 3 Same 4–6× · 777 = 9.0×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/38 ring-1 ring-amber-300/25 p-5 flex-1 min-h-[250px] flex flex-col items-center justify-center gap-4">
        <div className="grid grid-cols-3 gap-1.5 w-full text-[10px] font-extrabold text-center text-amber-200">
          <div className="rounded-lg bg-white/8 py-1">2 Same · 1.8×</div>
          <div className="rounded-lg bg-white/8 py-1">3 Same · 4–6×</div>
          <div className="rounded-lg bg-amber-400/20 py-1 text-yellow-200">777 · 9.0×</div>
        </div>

        <div className="grid grid-cols-3 gap-3 w-full max-w-[300px] p-3 rounded-3xl bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700 shadow-[0_14px_30px_-8px_rgba(245,158,11,0.55)]">
          {reels.map((idx, pos) => (
            <div
              key={pos}
              className={`h-24 rounded-2xl bg-slate-950 flex items-center justify-center text-5xl shadow-[inset_0_4px_12px_rgba(0,0,0,0.8)] ${
                spinning ? 'scale-95' : 'scale-100'
              } transition-transform`}
            >
              {SLOT_SYMBOLS[idx]}
            </div>
          ))}
        </div>

        <div className="w-full min-h-[42px] flex items-center justify-center">
          {spinning ? (
            <p className="text-xs font-extrabold text-yellow-200 animate-pulse">Reels ghoom rahi hain...</p>
          ) : result ? (
            <div
              className={`w-full rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs sm:text-sm font-extrabold ring-1 ${
                result.mult > 0
                  ? 'bg-emerald-500/25 ring-emerald-400/50 text-emerald-100'
                  : 'bg-rose-500/20 ring-rose-400/45 text-rose-100'
              }`}
            >
              <span>{result.mult > 0 ? `${result.label} (${result.mult}×)` : 'No match — Try again'}</span>
              <span className="font-mono">
                {result.mult > 0 ? `+₹${result.payout.toFixed(2)}` : `-₹${result.stake.toFixed(0)}`}
              </span>
            </div>
          ) : (
            <p className="text-xs text-slate-300 font-semibold">Triple 7️⃣ pe 9.0× Jackpot!</p>
          )}
        </div>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={9}
          winLabel="Jackpot (9×)"
          disabled={spinning}
          onRecharge={props.onRecharge}
          onAction={handleSpin}
          ctaIcon={<Sparkles className="w-4 h-4" />}
          ctaLabel={spinning ? 'Spinning...' : `Spin Slots · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-yellow-200 via-amber-400 to-pink-500 text-slate-950 border-b-pink-950"
        />
        <ArcadeHistoryBar bets={spinning ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}
