import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Minus,
  PauseCircle,
  Plane,
  Plus,
  RefreshCw,
  Trophy,
  Wallet,
} from 'lucide-react';
import { FullscreenGameShell } from '../FullscreenGameShell';
import { ARCADE_GAME_MAP, getArcadeSlugFromBetId } from '../../services/instantGameCatalog';
import {
  calculateCappedPayout,
  debitArcadeStake,
  PendingArcadeBet,
  settleArcadeStake,
} from '../../services/instantGameService';
import {
  AVIATOR_MAX_MULTIPLIER,
  AviatorCrashEntry,
  computeLiveAviatorRound,
  formatFlightDuration,
  LiveAviatorControl,
  loadAviatorCrashHistory,
  loadLocalAviatorControl,
  recordAviatorCrashHistory,
  subscribeAviatorControl,
} from '../../services/liveAviatorService';
import {
  playCountdownBeep,
  playRichSound,
  startJetEngineSound,
  stopJetEngineSound,
  updateJetEnginePitch,
} from '../../services/soundService';
import type { ArcadeGameProps } from './arcade/CardAndChanceGames';

type SlotId = 0 | 1;

interface BetSlotState {
  amount: string;
  autoCashoutEnabled: boolean;
  autoCashoutTarget: string;
  autoPlay: boolean;
  activeRoundId: number | null;
  cashedOutMult: number | null;
  cashedOutPayout: number;
  lost: boolean;
  placing: boolean;
}

const DEFAULT_SLOT = (amt: string, target: string): BetSlotState => ({
  amount: amt,
  autoCashoutEnabled: false,
  autoCashoutTarget: target,
  autoPlay: false,
  activeRoundId: null,
  cashedOutMult: null,
  cashedOutPayout: 0,
  lost: false,
  placing: false,
});

function formatMult(mult: number): string {
  if (mult >= 1000) {
    return mult.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return mult.toFixed(2);
}

interface ParachuteItem {
  id: number;
  leftPct: number;
  label: string;
}

function JetSvg({ flying, crashed }: { flying: boolean; crashed: boolean }) {
  return (
    <svg
      viewBox="0 0 180 68"
      className={`w-36 sm:w-40 h-auto drop-shadow-[0_12px_20px_rgba(0,0,0,0.48)] ${
        crashed ? 'opacity-25 scale-90' : 'opacity-100'
      }`}
    >
      <defs>
        <linearGradient id="awBodyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="52%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id="awGoldGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <linearGradient id="awCanopyGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="45%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
        <linearGradient id="awFlameOuter" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0%" stopColor="#FB923C" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#EF4444" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="awFlameInner" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="40%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Dual-Layer Supersonic Afterburner Plume */}
      {flying && !crashed && (
        <g className="animate-pulse">
          <path d="M40,36 L2,30 L12,36 L2,42 Z" fill="url(#awFlameOuter)" />
          <ellipse cx="26" cy="36" rx="18" ry="4.6" fill="url(#awFlameInner)" />
          <circle cx="34" cy="36" r="2.1" fill="#FFFFFF" opacity="0.95" />
        </g>
      )}

      {/* Far Rear Wing (Depth Perspective) */}
      <polygon
        points="82,28 104,24 94,16 74,23"
        fill="#CBD5E1"
        stroke="#0F172A"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Swept Tail Fin with Gold & Obsidian Racing Stripe */}
      <path
        d="M44,31 L30,7 L39,6 L62,28 Z"
        fill="url(#awGoldGrad)"
        stroke="#0F172A"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M36,9 L40,9 L56,28 L49,29 Z" fill="#0F172A" />
      <path d="M32,12 L35,11.5 L47,29 L44,30 Z" fill="#E11D48" />

      {/* Lower Horizontal Stabilizer */}
      <path
        d="M42,39 L28,50 L40,51 L60,42 Z"
        fill="#1E293B"
        stroke="#0F172A"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />

      {/* Exhaust Nozzle Housing */}
      <path
        d="M36,31.5 L45,30 L45,42 L36,40.5 Z"
        fill="#334155"
        stroke="#0F172A"
        strokeWidth="1.4"
      />
      <line x1="39" y1="31.5" x2="39" y2="40.5" stroke="#64748B" strokeWidth="1" />

      {/* Main Sculpted Supersonic Fuselage */}
      <path
        d="M43,29 C64,25 104,23 136,27 C150,29 162,33 171,36 C162,40 148,44 128,45 C98,46 66,44 43,42 Z"
        fill="url(#awBodyGrad)"
        stroke="#0F172A"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Sporty Crimson Nose Tip & Lower Belly Accent */}
      <path d="M153,30.8 C161,32.7 166,34.4 171,36 C166,37.8 160,39.5 152,41 L156,36 Z" fill="#E11D48" />
      <path
        d="M46,39.5 C78,42 114,42 146,40.5 C135,43.2 120,44.4 102,44.8 C78,45 58,43.6 46,41.6 Z"
        fill="#0F172A"
      />
      <path
        d="M46,29.5 C74,26.6 104,25.8 128,27.3 L123,29.5 C98,28.4 72,29 46,31.4 Z"
        fill="url(#awGoldGrad)"
      />

      {/* Panoramic Tinted Cockpit Canopy */}
      <path
        d="M114,25.6 C125,18.2 141,19.4 150,29.2 L120,28.2 Z"
        fill="url(#awCanopyGrad)"
        stroke="#0F172A"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M121,25 C127,20.8 136,21.2 142,26"
        fill="none"
        stroke="#E0F2FE"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.9"
      />
      <line x1="131" y1="20.6" x2="133" y2="28.3" stroke="#0F172A" strokeWidth="1.1" />

      {/* ArkingWin Brand Livery on Fuselage */}
      <text
        x="89"
        y="37.4"
        textAnchor="middle"
        fill="#0F172A"
        fontSize="8.2"
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.35"
      >
        ArkingWin
      </text>

      {/* Subtle Golden Speed Streak Beside Branding */}
      <path d="M51,34.5 L62,34.5 L60,36 L49,36 Z" fill="#FACC15" />
      <path d="M116,34.5 L146,34.5 L143,36.2 L114,36.2 Z" fill="#F59E0B" />

      {/* Foreground Swept Delta Wing with Navigation Tip */}
      <path
        d="M74,40 L114,39.5 L88,60 L72,58 Z"
        fill="url(#awGoldGrad)"
        stroke="#0F172A"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M84,42 L106,41.6 L87,56.5 L78,55.5 Z" fill="#0F172A" opacity="0.88" />
      <path d="M80,55.8 L86.5,56.4 L85.5,59 L79,58.2 Z" fill="#E11D48" />
      {/* Wingtip Strobe Light */}
      <circle cx="80" cy="59" r="1.8" fill={flying && !crashed ? '#34D399' : '#64748B'} />
    </svg>
  );
}

export function LiveAviatorGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.live_aviator;
  const [control, setControl] = useState<LiveAviatorControl>(() => loadLocalAviatorControl());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [slots, setSlots] = useState<[BetSlotState, BetSlotState]>([
    DEFAULT_SLOT('50', '2.00'),
    DEFAULT_SLOT('50', '5.00'),
  ]);
  const [parachutes, setParachutes] = useState<ParachuteItem[]>([]);
  const [bottomTab, setBottomTab] = useState<'bets' | 'rounds' | 'top'>('bets');
  const [realHistory, setRealHistory] = useState<AviatorCrashEntry[]>(() =>
    loadAviatorCrashHistory()
  );

  const pendingRefs = useRef<[PendingArcadeBet | null, PendingArcadeBet | null]>([null, null]);
  const roundRefs = useRef<[number | null, number | null]>([null, null]);
  const settledRefs = useRef<[number | null, number | null]>([null, null]);
  const autoPlayedRoundRef = useRef<[number | null, number | null]>([null, null]);
  const prevPhaseRef = useRef<string>('');
  const prevSecRef = useRef<number>(-1);
  const paraIdRef = useRef<number>(1);

  useEffect(() => subscribeAviatorControl(setControl), []);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 70);
    return () => {
      window.clearInterval(id);
      stopJetEngineSound();
    };
  }, []);

  const round = useMemo(() => computeLiveAviatorRound(nowMs, control), [nowMs, control]);

  const gameBets = useMemo(
    () => props.bets.filter((b) => getArcadeSlugFromBetId(b.betId) === 'live_aviator'),
    [props.bets]
  );

  const topWins = useMemo(
    () =>
      [...gameBets]
        .filter((b) => b.status === 'won' && b.payout > 0)
        .sort((a, b) => b.payout - a.payout)
        .slice(0, 12),
    [gameBets]
  );

  const totalLiveBets =
    (roundRefs.current[0] === round.roundId && pendingRefs.current[0] ? 1 : 0) +
    (roundRefs.current[1] === round.roundId && pendingRefs.current[1] ? 1 : 0);

  const updateSlot = (idx: SlotId, patch: Partial<BetSlotState>) => {
    setSlots((prev) => {
      const next: [BetSlotState, BetSlotState] = [{ ...prev[0] }, { ...prev[1] }];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const spawnParachute = (label: string) => {
    const id = paraIdRef.current++;
    const leftPct = 14 + ((id * 23) % 58);
    setParachutes((prev) => [...prev.slice(-4), { id, leftPct, label }]);
    window.setTimeout(() => {
      setParachutes((prev) => prev.filter((p) => p.id !== id));
    }, 2800);
  };

  // Phase sounds, continuous rising jet engine hum, and countdown beeps
  useEffect(() => {
    if (round.phase !== prevPhaseRef.current) {
      if (round.phase === 'flying') {
        playRichSound('takeoff');
        startJetEngineSound();
      } else if (round.phase === 'crashed') {
        stopJetEngineSound();
        if (prevPhaseRef.current === 'flying') {
          playRichSound('boom');
        }
        setRealHistory(
          recordAviatorCrashHistory({
            roundId: round.roundId,
            crash: round.crashPoint,
          })
        );
      } else if (round.phase === 'paused') {
        stopJetEngineSound();
      } else if (round.phase === 'betting') {
        stopJetEngineSound();
        prevSecRef.current = -1;
        setSlots((prev) => [
          roundRefs.current[0] !== round.roundId
            ? { ...prev[0], cashedOutMult: null, cashedOutPayout: 0, lost: false }
            : prev[0],
          roundRefs.current[1] !== round.roundId
            ? { ...prev[1], cashedOutMult: null, cashedOutPayout: 0, lost: false }
            : prev[1],
        ]);
      }
      prevPhaseRef.current = round.phase;
    }

    if (round.phase === 'flying') {
      updateJetEnginePitch(round.multiplier);
    }

    if (round.phase === 'betting' && round.bettingSecondsLeft > 0) {
      if (prevSecRef.current !== round.bettingSecondsLeft) {
        prevSecRef.current = round.bettingSecondsLeft;
        playCountdownBeep(round.bettingSecondsLeft);
      }
    }
  }, [round.phase, round.bettingSecondsLeft, round.multiplier, round.roundId]);

  const settleSlot = async (
    idx: SlotId,
    won: boolean,
    exitMult: number,
    targetRoundId: number
  ) => {
    const pending = pendingRefs.current[idx];
    if (!pending || settledRefs.current[idx] === targetRoundId) return;
    settledRefs.current[idx] = targetRoundId;
    pendingRefs.current[idx] = null;
    roundRefs.current[idx] = null;

    const payout = won
      ? calculateCappedPayout(
          pending.bet.totalAmount,
          pending.bet.deliveryAmount,
          exitMult,
          false,
          AVIATOR_MAX_MULTIPLIER
        )
      : 0;

    if (won) {
      updateSlot(idx, {
        activeRoundId: null,
        cashedOutMult: exitMult,
        cashedOutPayout: payout,
        lost: false,
      });
      spawnParachute(`₹${payout.toFixed(0)}`);
      playRichSound(exitMult >= 10 ? 'jackpot' : 'cashout');
    } else {
      updateSlot(idx, {
        activeRoundId: null,
        lost: true,
      });
    }

    try {
      await settleArcadeStake({
        pending,
        slug: 'live_aviator',
        won,
        payout,
        winningNumber: Math.min(9, Math.floor(exitMult)),
        resultDescription: won
          ? `Bet ${idx + 1} Cashout ${formatMult(exitMult)}x +₹${payout.toFixed(2)}`
          : `Bet ${idx + 1} Flew away @ ${formatMult(exitMult)}x`,
      });
      if (won) {
        props.onToast(
          'success',
          `Bet ${idx + 1} Cashed Out ${formatMult(exitMult)}×!`,
          `+₹${payout.toFixed(2)} credited`
        );
      }
    } catch (err) {
      props.onToast('error', 'Settlement warning', err instanceof Error ? err.message : undefined);
    }
  };

  const placeSlotBet = async (idx: SlotId) => {
    const slot = slots[idx];
    if (
      slot.placing ||
      round.phase !== 'betting' ||
      roundRefs.current[idx] === round.roundId
    ) {
      return;
    }
    const amt = Number(slot.amount);
    if (!Number.isFinite(amt) || amt < control.minBet) {
      props.onToast('warning', `Minimum ₹${control.minBet}`);
      return;
    }
    if (amt > control.maxBet) {
      props.onToast('warning', `Maximum ₹${control.maxBet.toLocaleString('en-IN')}`);
      return;
    }
    if (amt > props.balance) {
      props.onToast('warning', 'Balance kam hai', 'Wallet recharge karein.');
      props.onRecharge();
      return;
    }

    updateSlot(idx, { placing: true });
    playRichSound('bet');
    try {
      const targetNum = Math.min(
        AVIATOR_MAX_MULTIPLIER,
        Math.max(1.01, Number(slot.autoCashoutTarget) || 2)
      );
      const pending = await debitArcadeStake({
        uid: props.uid,
        slug: 'live_aviator',
        selectionValue: slot.autoCashoutEnabled
          ? `S${idx + 1}:${targetNum}`
          : `S${idx + 1}:LIVE`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        description: `Bet ${idx + 1} · Rd #${round.roundId % 10000}`,
      });
      pendingRefs.current[idx] = pending;
      roundRefs.current[idx] = round.roundId;
      settledRefs.current[idx] = null;
      updateSlot(idx, {
        placing: false,
        activeRoundId: round.roundId,
        cashedOutMult: null,
        cashedOutPayout: 0,
        lost: false,
      });
      props.onToast('success', `Bet ${idx + 1} Placed (₹${amt})`, 'Takeoff pe Cash Out dabao!');
    } catch (err) {
      updateSlot(idx, { placing: false });
      props.onToast('error', 'Bet failed', err instanceof Error ? err.message : undefined);
    }
  };

  // Auto-play, Auto-cashout, and crash settlement loop for both panels independently
  useEffect(() => {
    ([0, 1] as SlotId[]).forEach((idx) => {
      const slot = slots[idx];
      const betRoundId = roundRefs.current[idx];

      // Auto-play on fresh betting round
      if (
        slot.autoPlay &&
        round.phase === 'betting' &&
        round.bettingSecondsLeft <= 5 &&
        betRoundId === null &&
        autoPlayedRoundRef.current[idx] !== round.roundId
      ) {
        autoPlayedRoundRef.current[idx] = round.roundId;
        void placeSlotBet(idx);
      }

      if (!pendingRefs.current[idx] || betRoundId === null) return;

      const autoTarget = Math.min(
        AVIATOR_MAX_MULTIPLIER,
        Math.max(1.01, Number(slot.autoCashoutTarget) || 2)
      );

      if (round.roundId === betRoundId) {
        if (
          round.phase === 'flying' &&
          slot.autoCashoutEnabled &&
          round.multiplier >= autoTarget
        ) {
          void settleSlot(idx, true, autoTarget, betRoundId);
        } else if (round.phase === 'crashed') {
          void settleSlot(idx, false, round.crashPoint, betRoundId);
        }
      } else if (round.roundId > betRoundId) {
        void settleSlot(idx, false, 1.0, betRoundId);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round.roundId, round.phase, round.bettingSecondsLeft, round.multiplier, round.crashPoint, slots]);

  // Smooth logarithmic flight progress in the upper sky lane so the jet never covers the multiplier digits
  const flightProgress =
    round.phase === 'flying' || round.phase === 'crashed'
      ? Math.min(1, Math.log10(Math.max(1, round.multiplier)) / 2.2)
      : 0;
  const jetX = 10 + flightProgress * 56;
  const jetY = 40 - Math.pow(flightProgress, 0.72) * 18;
  const jetTilt = round.phase === 'flying' ? -8 - flightProgress * 10 : 0;

  // Build authentic recent strip from actually completed rounds (deduped)
  const displayHistory = useMemo(() => {
    const merged: AviatorCrashEntry[] = [];
    const seen = new Set<number>();
    for (const item of [...realHistory, ...round.recentCrashes]) {
      if (seen.has(item.roundId)) continue;
      seen.add(item.roundId);
      merged.push(item);
      if (merged.length >= 12) break;
    }
    return merged;
  }, [realHistory, round.recentCrashes]);

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Dual Bet Live Jet"
      themeClass="bg-gradient-to-b from-[#171820] via-[#1B1D26] to-[#111218]"
      balance={props.balance}
      onClose={() => {
        stopJetEngineSound();
        props.onClose();
      }}
      onRecharge={props.onRecharge}
    >
      {/* Top Recent Multipliers Strip (Sleek JetX Style, No Scrollbar) */}
      <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {displayHistory.slice(0, 10).map((item) => (
          <span
            key={item.roundId}
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold font-mono tabular-nums shrink-0 ${
              item.crash >= 10
                ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/40'
                : item.crash >= 2
                  ? 'bg-emerald-500/18 text-emerald-300 ring-1 ring-emerald-400/30'
                  : 'bg-white/8 text-slate-300 ring-1 ring-white/12'
            }`}
          >
            {formatMult(item.crash)}×
          </span>
        ))}
      </div>

      {/* JetX Twilight Sky & Supersonic Jet Arena */}
      <div className="relative overflow-hidden rounded-3xl bg-[linear-gradient(180deg,#2B2233_0%,#5B4358_34%,#9A6B72_66%,#CF9C84_100%)] ring-1 ring-white/20 min-h-[250px] sm:min-h-[272px] flex flex-col justify-between p-3.5 shadow-[0_14px_32px_-12px_rgba(0,0,0,0.65)]">
        {/* Soft Layered Horizon Clouds */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 120"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-45"
        >
          <path
            d="M0,78 Q55,48 115,68 T235,62 T345,56 T400,70 L400,120 L0,120 Z"
            fill="#F3D6C7"
          />
          <path
            d="M0,96 Q70,68 150,86 T300,78 T400,88 L400,120 L0,120 Z"
            fill="#E2B2A2"
          />
        </svg>

        {/* Subtle Curved Contrail behind Jet */}
        {(round.phase === 'flying' || round.phase === 'crashed') && (
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full z-0"
          >
            <path
              d={`M 0 58 Q ${Math.max(8, jetX * 0.45)} ${jetY + 14} ${jetX + 2} ${jetY}`}
              fill="none"
              stroke="rgba(254,240,138,0.35)"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Floating Top Info Row */}
        <div className="relative z-10 flex items-center justify-between text-[11px] font-extrabold">
          <span className="px-2.5 py-0.5 rounded-full bg-black/35 text-amber-200 font-mono backdrop-blur-xs">
            #{round.roundId % 100000}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-black/35 text-white font-mono backdrop-blur-xs">
            {round.phase === 'flying'
              ? formatFlightDuration(round.elapsedFlightSec)
              : `₹${control.minBet}–₹${control.maxBet.toLocaleString('en-IN')}`}
          </span>
        </div>

        {/* Drifting Parachutes on Cashouts */}
        {parachutes.map((p) => (
          <div
            key={p.id}
            style={{ left: `${p.leftPct}%`, top: '22%' }}
            className="pointer-events-none absolute z-20 flex flex-col items-center animate-bounce"
          >
            <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black font-mono shadow-md">
              {p.label}
            </span>
            <div className="w-6 h-4 rounded-t-full bg-sky-200/90 border border-slate-700 mt-0.5" />
          </div>
        ))}

        {/* Flying Supersonic Jet (Cleanly in Upper Sky Above Multiplier) */}
        {(round.phase === 'flying' || round.phase === 'crashed') && (
          <div
            className="pointer-events-none absolute z-10 transition-all duration-100 ease-linear"
            style={{
              left: `${jetX}%`,
              top: `${jetY}%`,
              transform: `translate(-22%, -50%) rotate(${jetTilt}deg)`,
            }}
          >
            <JetSvg flying={round.phase === 'flying'} crashed={round.phase === 'crashed'} />
          </div>
        )}

        {/* Multiplier Readout Positioned Cleanly Below the Jet Lane */}
        <div className="relative z-20 text-center mt-auto mb-1.5 pt-16">
          {round.phase === 'paused' ? (
            <div className="inline-flex flex-col items-center gap-1.5 text-amber-100 bg-black/45 px-5 py-3 rounded-2xl backdrop-blur-xs">
              <PauseCircle className="w-8 h-8 text-amber-300" />
              <p className="text-sm font-black">FLIGHT PAUSED</p>
              <p className="text-[11px] text-slate-200">Agli flight jald shuru hogi</p>
            </div>
          ) : round.phase === 'betting' ? (
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-amber-200 drop-shadow">
                Place Your Bets
              </p>
              <p className="text-5xl font-black font-mono tabular-nums text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)]">
                {round.bettingSecondsLeft}s
              </p>
              <div className="mt-2 h-1.5 w-44 mx-auto rounded-full bg-black/35 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-300 to-yellow-400 transition-all duration-100"
                  style={{ width: `${Math.min(100, (round.bettingSecondsLeft / 6.5) * 100)}%` }}
                />
              </div>
            </div>
          ) : (
            <div>
              {round.phase === 'crashed' && (
                <p className="text-xs font-black uppercase tracking-wider text-rose-100 bg-rose-600/85 inline-block px-3 py-0.5 rounded-full mb-1">
                  CRASHED!
                </p>
              )}
              <p
                className={`text-5xl sm:text-6xl font-black font-mono tabular-nums tracking-tight leading-none drop-shadow-[0_4px_16px_rgba(0,0,0,0.5)] ${
                  round.phase === 'crashed' ? 'text-rose-200' : 'text-white'
                }`}
              >
                {formatMult(round.multiplier)}
                <span className="italic font-bold text-3xl sm:text-4xl ml-1 opacity-90">×</span>
              </p>
            </div>
          )}
        </div>

        {/* Bottom Floating Bets Counter Pill */}
        <div className="relative z-10 flex justify-center">
          <span className="px-4 py-1 rounded-full bg-black/35 backdrop-blur-xs text-[11px] font-extrabold text-white ring-1 ring-white/15">
            {totalLiveBets > 0
              ? `${totalLiveBets} Active ${totalLiveBets === 1 ? 'Bet' : 'Bets'}`
              : round.phase === 'flying'
                ? 'Flight Live'
                : 'Waiting for takeoff'}
          </span>
        </div>
      </div>

      {/* Dual Independent Bet Panels (JetX Style) */}
      <div className="space-y-2.5">
        {([0, 1] as SlotId[]).map((idx) => {
          const slot = slots[idx];
          const hasLiveBet =
            roundRefs.current[idx] === round.roundId && pendingRefs.current[idx] !== null;
          const amountNum = Number(slot.amount) || 0;
          const cashoutEst =
            hasLiveBet && pendingRefs.current[idx]
              ? calculateCappedPayout(
                  pendingRefs.current[idx]!.bet.totalAmount,
                  pendingRefs.current[idx]!.bet.deliveryAmount,
                  round.multiplier,
                  false,
                  AVIATOR_MAX_MULTIPLIER
                )
              : 0;

          const stepAmount = (delta: number) => {
            const cur = Number(slot.amount) || control.minBet;
            const next = Math.min(control.maxBet, Math.max(control.minBet, cur + delta));
            updateSlot(idx, { amount: String(next) });
            playRichSound('tap');
          };

          return (
            <div
              key={idx}
              className="rounded-2xl bg-[#20232C] ring-1 ring-white/10 p-3 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
            >
              {/* Top Row: Auto Cashout Toggle + Auto Play */}
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-300">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    disabled={hasLiveBet}
                    onClick={() => updateSlot(idx, { autoCashoutEnabled: !slot.autoCashoutEnabled })}
                    className={`relative w-10 h-5 rounded-full transition-colors shrink-0 cursor-pointer ${
                      slot.autoCashoutEnabled ? 'bg-amber-400' : 'bg-slate-600'
                    }`}
                    aria-label={`Toggle auto cashout for bet ${idx + 1}`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        slot.autoCashoutEnabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                  <span className="whitespace-nowrap">Auto cashout</span>
                  {slot.autoCashoutEnabled && (
                    <div className="flex items-center bg-black/40 rounded-lg px-2 py-0.5 ring-1 ring-amber-400/40">
                      <input
                        type="number"
                        min="1.05"
                        max={AVIATOR_MAX_MULTIPLIER}
                        step="0.5"
                        disabled={hasLiveBet}
                        value={slot.autoCashoutTarget}
                        onChange={(e) => updateSlot(idx, { autoCashoutTarget: e.target.value })}
                        className="w-14 bg-transparent text-amber-300 font-mono text-[11px] font-black focus:outline-none text-right"
                      />
                      <span className="text-amber-300 font-bold ml-0.5">×</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    updateSlot(idx, { autoPlay: !slot.autoPlay });
                    playRichSound('tap');
                  }}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold cursor-pointer transition-colors shrink-0 ${
                    slot.autoPlay
                      ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/40'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>Auto play</span>
                  <RefreshCw className={`w-3 h-3 ${slot.autoPlay ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* Main Controls Row: Left Stepper + Presets | Right Bright Yellow Bet / Green Cash Out */}
              <div className="grid grid-cols-[1.2fr_1fr] gap-2.5 items-stretch">
                <div className="space-y-1.5">
                  <div className="flex items-center bg-[#14161D] rounded-xl ring-1 ring-white/10 p-1 gap-1">
                    <button
                      type="button"
                      disabled={hasLiveBet}
                      onClick={() => stepAmount(-10)}
                      className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer disabled:opacity-45"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      disabled={hasLiveBet}
                      value={slot.amount}
                      onChange={(e) => updateSlot(idx, { amount: e.target.value })}
                      className="flex-1 w-full bg-transparent text-center font-mono text-sm font-black text-white focus:outline-none min-w-0"
                    />
                    <button
                      type="button"
                      disabled={hasLiveBet}
                      onClick={() => stepAmount(10)}
                      className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer disabled:opacity-45"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {([20, 50, 100] as const).map((val) => (
                      <button
                        key={val}
                        type="button"
                        disabled={hasLiveBet}
                        onClick={() => {
                          updateSlot(idx, { amount: String(val) });
                          playRichSound('tap');
                        }}
                        className="min-h-[28px] rounded-full bg-[#2B2F3B] hover:bg-[#383D4C] text-[11px] font-bold text-slate-200 cursor-pointer disabled:opacity-45"
                      >
                        {val}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={hasLiveBet}
                      onClick={() => {
                        const maxAllowed = Math.min(
                          control.maxBet,
                          Math.max(control.minBet, Math.floor(props.balance))
                        );
                        updateSlot(idx, { amount: String(maxAllowed) });
                        playRichSound('tap');
                      }}
                      className="min-h-[28px] rounded-full bg-[#2B2F3B] hover:bg-[#383D4C] text-[11px] font-bold text-amber-300 cursor-pointer disabled:opacity-45"
                    >
                      Max
                    </button>
                  </div>
                </div>

                {/* Action Button */}
                {hasLiveBet && round.phase === 'flying' ? (
                  <button
                    type="button"
                    onClick={() => void settleSlot(idx, true, round.multiplier, round.roundId)}
                    className="rounded-2xl bg-gradient-to-b from-emerald-300 via-emerald-400 to-teal-500 text-slate-950 font-black border-b-[4px] border-teal-800 active:translate-y-[2px] cursor-pointer flex flex-col items-center justify-center px-2 shadow-[0_8px_20px_-4px_rgba(16,185,129,0.65)]"
                  >
                    <span className="text-xs uppercase tracking-tight flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5" />
                      Cash Out
                    </span>
                    <span className="text-sm font-mono tabular-nums">
                      ₹{cashoutEst.toFixed(2)}
                    </span>
                  </button>
                ) : hasLiveBet && round.phase === 'betting' ? (
                  <div className="rounded-2xl bg-amber-400/20 ring-1 ring-amber-300/50 text-amber-200 flex flex-col items-center justify-center px-2 text-center">
                    <span className="text-xs font-black">LOCKED</span>
                    <span className="text-[11px] font-mono">{round.bettingSecondsLeft}s to fly</span>
                  </div>
                ) : slot.cashedOutMult !== null ? (
                  <div className="rounded-2xl bg-emerald-500/20 ring-1 ring-emerald-400/45 text-emerald-200 flex flex-col items-center justify-center px-2 text-center">
                    <span className="text-xs font-black">{formatMult(slot.cashedOutMult)}× WON</span>
                    <span className="text-[11px] font-mono">+₹{slot.cashedOutPayout.toFixed(2)}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={slot.placing || round.phase !== 'betting'}
                    onClick={() => void placeSlotBet(idx)}
                    className="rounded-2xl bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#EAB308] text-slate-950 font-black border-b-[4px] border-[#A16207] active:translate-y-[2px] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex flex-col items-center justify-center px-2 shadow-[0_8px_18px_-6px_rgba(250,204,21,0.55)]"
                  >
                    <span className="text-base font-mono tabular-nums leading-tight">
                      ₹{amountNum.toFixed(2)}
                    </span>
                    <span className="text-[11px] font-extrabold opacity-85 flex items-center gap-1">
                      <Plane className="w-3 h-3" />
                      {round.phase === 'paused'
                        ? 'Paused'
                        : round.phase !== 'betting'
                          ? 'Wait...'
                          : slot.placing
                            ? 'Betting...'
                            : 'Bet'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Tabs: My Bets / Rounds / Top */}
      <div className="rounded-2xl bg-[#1C1F27] ring-1 ring-white/10 p-3 space-y-2.5">
        <div className="grid grid-cols-3 gap-1 bg-black/35 p-1 rounded-xl">
          {(
            [
              { id: 'bets', label: `My Bets (${gameBets.length})` },
              { id: 'rounds', label: 'Rounds' },
              { id: 'top', label: 'Top Wins' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBottomTab(tab.id)}
              className={`min-h-[32px] rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                bottomTab === tab.id ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {bottomTab === 'bets' && (
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {gameBets.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-3">
                Abhi tak koi Aviator bet nahi laga hai
              </p>
            ) : (
              gameBets.slice(0, 12).map((b) => (
                <div
                  key={b.betId}
                  className="rounded-xl bg-white/5 px-3 py-2 flex items-center justify-between text-[11px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-200 truncate">
                      {b.selectionValue.replace('S1:', 'Side 1 · ').replace('S2:', 'Side 2 · ').replace('LIVE:', 'Auto ')}
                    </span>
                    <span className="text-slate-400 font-mono">₹{b.totalAmount.toFixed(0)}</span>
                  </div>
                  <span
                    className={`font-mono font-black ${
                      b.status === 'pending'
                        ? 'text-amber-300'
                        : b.status === 'won'
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                    }`}
                  >
                    {b.status === 'pending'
                      ? 'LIVE'
                      : b.status === 'won'
                        ? `+₹${b.payout.toFixed(2)}`
                        : 'Crashed'}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {bottomTab === 'rounds' && (
          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
            {displayHistory.map((r) => (
              <span
                key={r.roundId}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-black ${
                  r.crash >= 10
                    ? 'bg-amber-400/20 text-amber-200'
                    : r.crash >= 2
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/10 text-slate-300'
                }`}
              >
                {formatMult(r.crash)}×
              </span>
            ))}
          </div>
        )}

        {bottomTab === 'top' && (
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {topWins.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-3">
                Pehla big cashout jeetne par yahan dikhega!
              </p>
            ) : (
              topWins.map((b, idx) => (
                <div
                  key={b.betId}
                  className="rounded-xl bg-amber-400/10 ring-1 ring-amber-300/20 px-3 py-2 flex items-center justify-between text-[11px]"
                >
                  <span className="flex items-center gap-1.5 text-amber-100 font-bold">
                    <Trophy className="w-3.5 h-3.5 text-amber-300" />
                    #{idx + 1} · Bet ₹{b.totalAmount.toFixed(0)}
                  </span>
                  <span className="font-mono font-black text-emerald-300">
                    +₹{b.payout.toFixed(2)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </FullscreenGameShell>
  );
}
