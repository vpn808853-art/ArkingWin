import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Flag, Play, RotateCcw, Trophy, Wallet } from 'lucide-react';
import { FullscreenGameShell } from '../FullscreenGameShell';
import { ARCADE_GAME_MAP, getArcadeSlugFromBetId } from '../../services/instantGameCatalog';
import {
  calculateCappedPayout,
  debitArcadeStake,
  PendingArcadeBet,
  settleArcadeStake,
} from '../../services/instantGameService';

function randomFloat(): number {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] / 4294967296;
  }
  return Math.random();
}
import {
  playCarHorn,
  playCarWhoosh,
  playChickenCluck,
  playChickenCrash,
  playRichSound,
  playRoosterCrow,
} from '../../services/soundService';
import { ArcadeHistoryBar, ArcadeStakePanel } from './InstantGameControls';
import type { ArcadeGameProps } from './arcade/CardAndChanceGames';

type DifficultyId = 'easy' | 'medium' | 'hard';
type GamePhase = 'idle' | 'playing' | 'won' | 'crashed';

interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  crashProb: number;
  multipliers: number[];
}

const DIFFICULTIES: DifficultyConfig[] = [
  {
    id: 'easy',
    label: 'Easy',
    crashProb: 0.2,
    multipliers: [1.18, 1.42, 1.75, 2.2, 2.8, 3.6, 4.9, 6.8],
  },
  {
    id: 'medium',
    label: 'Medium',
    crashProb: 0.28,
    multipliers: [1.3, 1.72, 2.3, 3.1, 4.2, 5.6, 7.3, 9.0],
  },
  {
    id: 'hard',
    label: 'Hard',
    crashProb: 0.4,
    multipliers: [1.55, 2.4, 3.6, 5.2, 6.8, 7.9, 8.5, 9.0],
  },
];

const CAR_PALETTES = [
  { body: '#EF4444', dark: '#991B1B', roof: '#FCA5A5', label: 'red' },
  { body: '#3B82F6', dark: '#1E3A8A', roof: '#93C5FD', label: 'blue' },
  { body: '#FACC15', dark: '#A16207', roof: '#FEF08A', label: 'taxi' },
  { body: '#10B981', dark: '#065F46', roof: '#6EE7B7', label: 'suv' },
  { body: '#F97316', dark: '#9A3412', roof: '#FDBA74', label: 'sport' },
];

interface ActiveCar {
  id: number;
  lane: number; // 0..7
  colorIdx: number;
  isCrashCar?: boolean;
}

/** Cute detailed top-down/3/4 Rooster SVG */
function ChickenSvg({
  hopping,
  crashed,
  won,
}: {
  hopping: boolean;
  crashed: boolean;
  won: boolean;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`w-12 h-12 drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)] transition-transform duration-200 ${
        hopping ? '-translate-y-2 scale-110' : ''
      } ${crashed ? 'rotate-90 scale-90 opacity-75' : ''} ${won ? 'animate-bounce' : ''}`}
    >
      {/* Victory Golden Crown */}
      {won && (
        <path
          d="M22,12 L25,4 L32,10 L39,4 L42,12 Z"
          fill="#FACC15"
          stroke="#78350F"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      )}
      {/* Ground shadow */}
      {!crashed && <ellipse cx="32" cy="54" rx="15" ry="4.5" fill="rgba(0,0,0,0.32)" />}
      {/* Feet */}
      <path d="M25,47 L23,54 M23,54 L19,55 M23,54 L26,56" stroke="#F97316" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M38,47 L40,54 M40,54 L37,56 M40,54 L44,55" stroke="#F97316" strokeWidth="2.8" strokeLinecap="round" />
      {/* Tail Feathers */}
      <path d="M12,34 Q6,26 15,24 Q11,18 20,22" fill="#E2E8F0" stroke="#334155" strokeWidth="1.5" strokeLinejoin="round" />
      {/* Plump White Body */}
      <ellipse cx="31" cy="36" rx="16" ry="14" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
      <path d="M18,39 Q31,49 44,39" fill="#F1F5F9" />
      {/* Flapping Wing */}
      <path
        d={
          hopping
            ? 'M18,30 Q10,20 22,20 Q30,24 27,34 Z'
            : 'M18,34 Q20,27 29,31 Q31,39 22,40 Z'
        }
        fill="#E2E8F0"
        stroke="#1E293B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Head */}
      <circle cx="40" cy="24" r="10.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
      {/* Bright Red Rooster Comb */}
      <path
        d="M33,15 C32,8 38,7 40,12 C42,6 48,8 46,15 Z"
        fill="#EF4444"
        stroke="#7F1D1D"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Red Wattle */}
      <ellipse cx="48" cy="28" rx="2.6" ry="3.6" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1" />
      {/* Orange Beak */}
      <polygon points="48,22 57,25 48,27.5" fill="#F97316" stroke="#9A3412" strokeWidth="1.3" strokeLinejoin="round" />
      {/* Eye */}
      {crashed ? (
        <g stroke="#0F172A" strokeWidth="2" strokeLinecap="round">
          <line x1="40" y1="19" x2="45" y2="24" />
          <line x1="45" y1="19" x2="40" y2="24" />
        </g>
      ) : (
        <g>
          <circle cx="42.5" cy="21.5" r="2.6" fill="#0F172A" />
          <circle cx="43.3" cy="20.7" r="0.9" fill="#FFFFFF" />
        </g>
      )}
    </svg>
  );
}

/** Detailed Top-Down Speeding Car SVG pointing downward down the highway lane */
function CarSvg({ colorIdx }: { colorIdx: number }) {
  const c = CAR_PALETTES[colorIdx % CAR_PALETTES.length];
  return (
    <svg
      viewBox="0 0 46 82"
      className="w-11 h-[74px] drop-shadow-[0_10px_14px_rgba(0,0,0,0.55)]"
    >
      {/* Headlight Glow Beams */}
      <polygon points="8,72 18,72 20,82 4,82" fill="#FEF08A" opacity="0.45" />
      <polygon points="28,72 38,72 42,82 26,82" fill="#FEF08A" opacity="0.45" />
      {/* Wheels */}
      <rect x="2" y="14" width="5" height="14" rx="2" fill="#0F172A" />
      <rect x="39" y="14" width="5" height="14" rx="2" fill="#0F172A" />
      <rect x="2" y="50" width="5" height="14" rx="2" fill="#0F172A" />
      <rect x="39" y="50" width="5" height="14" rx="2" fill="#0F172A" />
      {/* Car Body */}
      <rect
        x="6"
        y="4"
        width="34"
        height="68"
        rx="10"
        fill={c.body}
        stroke="#0F172A"
        strokeWidth="2"
      />
      {/* Racing Stripe */}
      <rect x="21" y="5" width="4" height="66" fill="#FFFFFF" opacity="0.28" />
      {/* Rear Glass */}
      <rect x="11" y="13" width="24" height="9" rx="3" fill="#1E293B" />
      {/* Roof */}
      <rect x="11" y="23" width="24" height="22" rx="5" fill={c.roof} stroke={c.dark} strokeWidth="1.2" />
      {c.label === 'taxi' && (
        <rect x="17" y="30" width="12" height="5" rx="1.5" fill="#18181B" />
      )}
      {/* Windshield */}
      <path d="M10,46 L36,46 L34,58 L12,58 Z" fill="#0EA5E9" opacity="0.82" stroke="#0F172A" strokeWidth="1.2" />
      <line x1="14" y1="49" x2="21" y2="55" stroke="#E0F2FE" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
      {/* Headlights */}
      <rect x="9" y="68" width="8" height="4" rx="1.5" fill="#FEF08A" />
      <rect x="29" y="68" width="8" height="4" rx="1.5" fill="#FEF08A" />
      {/* Taillights */}
      <rect x="9" y="4" width="7" height="2.8" rx="1" fill="#FCA5A5" />
      <rect x="30" y="4" width="7" height="2.8" rx="1" fill="#FCA5A5" />
    </svg>
  );
}

export function ChickenRoadGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.chicken_road;
  const [difficultyId, setDifficultyId] = useState<DifficultyId>('medium');
  const [amountInput, setAmountInput] = useState('50');
  const [phase, setPhase] = useState<GamePhase>('idle');
  const [currentLane, setCurrentLane] = useState(-1); // -1 = Start grass, 0..7 = Lanes, 8 = Finish
  const [busy, setBusy] = useState(false);
  const [hopping, setHopping] = useState(false);
  const [crashLane, setCrashLane] = useState<number | null>(null);
  const [cars, setCars] = useState<ActiveCar[]>([]);
  const [lastResult, setLastResult] = useState<{ won: boolean; text: string; amount: number } | null>(null);
  const [feathers, setFeathers] = useState(false);

  const pendingRef = useRef<PendingArcadeBet | null>(null);
  const carIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);
  const laneRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);

  const diff = useMemo(
    () => DIFFICULTIES.find((d) => d.id === difficultyId) || DIFFICULTIES[1],
    [difficultyId]
  );

  const gameBets = useMemo(
    () => props.bets.filter((b) => getArcadeSlugFromBetId(b.betId) === 'chicken_road'),
    [props.bets]
  );

  const queueTimeout = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  };

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  // Spawn lively highway traffic cars periodically (with subtle car whoosh sound)
  useEffect(() => {
    const spawnAmbientCar = () => {
      const lane = Math.floor(Math.random() * 8);
      // Avoid driving directly onto the chicken while player stands safely on a lane
      if (phase === 'playing' && lane === currentLane) return;
      if (crashLane === lane) return;
      const id = carIdRef.current++;
      const colorIdx = Math.floor(Math.random() * CAR_PALETTES.length);
      setCars((prev) => [...prev.filter((c) => c.lane !== lane || c.isCrashCar), { id, lane, colorIdx }]);
      if (phase === 'playing' && Math.abs(lane - currentLane) <= 2) {
        playCarWhoosh(0.5);
      }
      queueTimeout(() => {
        setCars((prev) => prev.filter((c) => c.id !== id));
      }, 1500);
    };

    const interval = window.setInterval(spawnAmbientCar, 1250);
    return () => window.clearInterval(interval);
  }, [phase, currentLane, crashLane]);

  // Auto-center active lane on mobile scroll strip
  useEffect(() => {
    const el = laneRefs.current[Math.max(0, Math.min(7, currentLane))];
    if (el) {
      el.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' });
    } else if (currentLane === -1 && scrollWrapRef.current) {
      scrollWrapRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, [currentLane]);

  const activeMultiplier =
    currentLane >= 0 && currentLane < 8
      ? diff.multipliers[currentLane]
      : currentLane >= 8
        ? diff.multipliers[7]
        : 1.0;

  const currentCashoutPayout = useMemo(() => {
    if (!pendingRef.current || currentLane < 0) return 0;
    return calculateCappedPayout(
      pendingRef.current.bet.totalAmount,
      pendingRef.current.bet.deliveryAmount,
      activeMultiplier
    );
  }, [activeMultiplier, currentLane]);

  const finishRound = async (won: boolean, mult: number, laneHit: number | null) => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;

    const payout = won
      ? calculateCappedPayout(pending.bet.totalAmount, pending.bet.deliveryAmount, mult)
      : 0;

    try {
      await settleArcadeStake({
        pending,
        slug: 'chicken_road',
        won,
        payout,
        winningNumber: Math.min(9, Math.max(0, laneHit ?? currentLane + 1)),
        resultDescription: won
          ? `Chicken Road ${diff.label} · ${mult.toFixed(2)}× +₹${payout.toFixed(2)}`
          : `Chicken Road Hit on Lane ${(laneHit ?? 0) + 1}`,
      });
    } catch (err) {
      props.onToast('error', 'Settlement warning', err instanceof Error ? err.message : undefined);
    }

    if (won) {
      setLastResult({
        won: true,
        text: `Golden Cashout @ ${mult.toFixed(2)}×`,
        amount: payout,
      });
      props.onToast('success', `Murga Jeet Gaya! (${mult.toFixed(2)}×)`, `+₹${payout.toFixed(2)} wallet mein joda gaya.`);
    } else {
      setLastResult({
        won: false,
        text: `Gaadi ne takkar maari! (Lane ${(laneHit ?? 0) + 1})`,
        amount: pending.bet.totalAmount,
      });
      props.onToast('warning', 'Gaadi Aa Gayi!', 'Agli baar sahi time pe Cash Out karein.');
    }
  };

  const stepOntoLane = async (nextLane: number) => {
    setHopping(true);
    playChickenCluck(1.0);
    queueTimeout(() => setHopping(false), 260);

    const isCrash = randomFloat() < diff.crashProb;

    if (isCrash) {
      // Spawn crash car zooming down the exact target lane!
      const id = carIdRef.current++;
      setCurrentLane(nextLane);
      setCrashLane(nextLane);
      setFeathers(true);
      setCars((prev) => [
        ...prev.filter((c) => c.lane !== nextLane),
        { id, lane: nextLane, colorIdx: nextLane % 2 === 0 ? 0 : 2, isCrashCar: true },
      ]);
      playChickenCrash();
      setPhase('crashed');
      setBusy(false);
      await finishRound(false, 0, nextLane);
      return;
    }

    // Safe lane hop! Play passing car whoosh in nearby lane
    setCurrentLane(nextLane);
    queueTimeout(() => playCarWhoosh(0.85), 110);

    // Reached final Golden Finish line (Lane 8)!
    if (nextLane >= 7) {
      setPhase('won');
      setBusy(false);
      playRoosterCrow();
      await finishRound(true, diff.multipliers[7], nextLane);
    } else {
      playRichSound('win');
      setBusy(false);
    }
  };

  const handleStartGame = async () => {
    if (busy || phase === 'playing') return;
    const amt = Number(amountInput);
    if (!Number.isFinite(amt) || amt < 10) {
      props.onToast('warning', 'Minimum ₹10 bet lagayein.');
      return;
    }
    if (amt > props.balance) {
      props.onToast('warning', 'Balance kam hai', 'Wallet recharge karein.');
      props.onRecharge();
      return;
    }

    setBusy(true);
    setLastResult(null);
    setCrashLane(null);
    setFeathers(false);
    setCars([]);
    setCurrentLane(-1);
    playCarHorn(true);

    try {
      const pending = await debitArcadeStake({
        uid: props.uid,
        slug: 'chicken_road',
        selectionValue: `${diff.id.toUpperCase()}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        description: `Chicken Road (${diff.label}) ₹${amt}`,
      });
      pendingRef.current = pending;
      setPhase('playing');
      queueTimeout(() => {
        void stepOntoLane(0);
      }, 220);
    } catch (err) {
      setBusy(false);
      props.onToast('error', 'Start failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleNextStep = () => {
    if (busy || phase !== 'playing' || currentLane >= 7) return;
    setBusy(true);
    void stepOntoLane(currentLane + 1);
  };

  const handleCashOut = async () => {
    if (busy || phase !== 'playing' || currentLane < 0) return;
    setBusy(true);
    const mult = diff.multipliers[currentLane];
    setPhase('won');
    playRoosterCrow();
    await finishRound(true, mult, currentLane);
    setBusy(false);
  };

  const handleReset = () => {
    setPhase('idle');
    setCurrentLane(-1);
    setCrashLane(null);
    setFeathers(false);
    setLastResult(null);
    setCars((prev) => prev.filter((c) => !c.isCrashCar));
    playRichSound('tap');
  };

  const nextMult =
    currentLane < 7 ? diff.multipliers[currentLane + 1] : diff.multipliers[7];

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Gaadi se bachke road paar karo"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      {/* Inline Keyframe Styles via Tailwind Arbitrary Values */}
      <style>{`
        @keyframes awCarDrive {
          0% { transform: translateY(-96px); opacity: 0.95; }
          100% { transform: translateY(290px); opacity: 0.95; }
        }
        @keyframes awCarCrash {
          0% { transform: translateY(-100px); }
          52% { transform: translateY(96px); }
          100% { transform: translateY(96px); }
        }
        @keyframes awFeatherBurst {
          0% { transform: translate(0, 0) scale(1); opacity: 1; }
          100% { transform: translate(var(--fx), var(--fy)) rotate(140deg) scale(0.4); opacity: 0; }
        }
      `}</style>

      {/* Difficulty Selector */}
      <div className="grid grid-cols-3 gap-1.5 bg-black/30 p-1 rounded-2xl ring-1 ring-white/10">
        {DIFFICULTIES.map((d) => {
          const active = difficultyId === d.id;
          return (
            <button
              key={d.id}
              type="button"
              disabled={phase === 'playing'}
              onClick={() => {
                setDifficultyId(d.id);
                playChickenCluck(0.55);
              }}
              className={`min-h-[36px] rounded-xl text-xs font-extrabold transition-all cursor-pointer disabled:opacity-60 ${
                active
                  ? d.id === 'hard'
                    ? 'bg-rose-500 text-white shadow'
                    : d.id === 'medium'
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {d.label} · {d.multipliers[7]}×
            </button>
          );
        })}
      </div>

      {/* Highway Crossing Arena */}
      <div className="relative rounded-3xl overflow-hidden bg-[#1D2430] ring-1 ring-white/15 shadow-[0_16px_34px_-12px_rgba(0,0,0,0.75)]">
        {/* Top Highway Status Strip */}
        <div className="px-3.5 py-2 bg-black/45 flex items-center justify-between text-[11px] font-extrabold border-b border-white/10">
          <span className="text-amber-300 font-mono">
            {phase === 'playing'
              ? `LANE ${currentLane + 1} / 8`
              : phase === 'won'
                ? 'SAFE CROSSING!'
                : phase === 'crashed'
                  ? 'ACCIDENT!'
                  : 'READY TO CROSS'}
          </span>
          <span className="text-emerald-300 font-mono">
            {activeMultiplier.toFixed(2)}×
          </span>
        </div>

        {/* Scrollable Asphalt Highway Lanes */}
        <div
          ref={scrollWrapRef}
          className="flex items-stretch h-[250px] overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden select-none"
        >
          {/* Start Green Grass Sidewalk */}
          <div className="relative w-20 shrink-0 bg-gradient-to-b from-emerald-700 via-green-700 to-emerald-800 border-r-[4px] border-amber-400 flex flex-col items-center justify-center">
            <span className="absolute top-2 text-[9px] font-black uppercase tracking-wider text-emerald-100/80">
              Start
            </span>
            {currentLane === -1 && (
              <div className="relative z-20">
                <ChickenSvg hopping={hopping} crashed={false} won={false} />
              </div>
            )}
          </div>

          {/* 8 Highway Traffic Lanes */}
          {diff.multipliers.map((mult, idx) => {
            const passed = currentLane > idx;
            const isCurrent = currentLane === idx;
            const isNext = phase === 'playing' && currentLane + 1 === idx;
            const isHit = crashLane === idx;
            const laneCars = cars.filter((c) => c.lane === idx);

            return (
              <div
                key={idx}
                ref={(el) => {
                  laneRefs.current[idx] = el;
                }}
                onClick={() => {
                  if (isNext && !busy) handleNextStep();
                }}
                className={`relative w-[84px] shrink-0 flex flex-col items-center justify-center border-r-2 border-dashed border-white/35 transition-colors ${
                  isHit
                    ? 'bg-gradient-to-b from-rose-950/90 via-[#381B22] to-rose-950/90'
                    : isCurrent
                      ? 'bg-[#2E3849]'
                      : isNext
                        ? 'bg-[#2A3342] cursor-pointer hover:bg-[#344055]'
                        : 'bg-[#232A36]'
                }`}
              >
                {/* Painted Asphalt Lane Number */}
                <span className="absolute top-2 text-[9px] font-black font-mono text-white/35">
                  L{idx + 1}
                </span>

                {/* Speeding Cars */}
                {laneCars.map((car) => (
                  <div
                    key={car.id}
                    className="pointer-events-none absolute left-1/2 -ml-[22px] top-0 z-30"
                    style={{
                      animation: car.isCrashCar
                        ? 'awCarCrash 0.55s cubic-bezier(0.2, 0.9, 0.3, 1) forwards'
                        : 'awCarDrive 1.35s linear forwards',
                    }}
                  >
                    <CarSvg colorIdx={car.colorIdx} />
                  </div>
                ))}

                {/* Multiplier Manhole Coin Pad */}
                <div
                  className={`relative z-10 w-14 h-14 rounded-full flex flex-col items-center justify-center font-mono transition-all border-b-[4px] ${
                    passed
                      ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border-amber-700 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                      : isHit
                        ? 'bg-rose-600/80 text-white border-rose-950'
                        : isNext
                          ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 border-emerald-900 ring-2 ring-emerald-200 animate-pulse'
                          : 'bg-[#171C24] text-slate-200 border-black/60 ring-1 ring-white/15'
                  }`}
                >
                  <span className="text-[11px] font-black tabular-nums">
                    {passed ? '✓' : `${mult.toFixed(mult % 1 === 0 ? 1 : 2)}×`}
                  </span>
                </div>

                {/* Chicken Sprite when standing on this lane */}
                {isCurrent && (
                  <div className="relative z-20 -mt-12">
                    <ChickenSvg
                      hopping={hopping}
                      crashed={phase === 'crashed'}
                      won={phase === 'won'}
                    />
                    {feathers && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        {[
                          { fx: '-28px', fy: '-26px' },
                          { fx: '26px', fy: '-22px' },
                          { fx: '-20px', fy: '20px' },
                          { fx: '24px', fy: '18px' },
                        ].map((f, i) => (
                          <span
                            key={i}
                            className="absolute w-3.5 h-2 rounded-full bg-white shadow"
                            style={{
                              ['--fx' as string]: f.fx,
                              ['--fy' as string]: f.fy,
                              animation: 'awFeatherBurst 0.7s ease-out forwards',
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Curb Reflector */}
                <span className="absolute bottom-2 w-6 h-1 rounded-full bg-amber-300/40" />
              </div>
            );
          })}

          {/* Golden Checkered Finish Grass */}
          <div className="relative w-20 shrink-0 bg-gradient-to-b from-amber-400 via-yellow-500 to-amber-600 border-l-[4px] border-white flex flex-col items-center justify-center gap-1">
            <Trophy className="w-6 h-6 text-slate-950" />
            <span className="text-[10px] font-black uppercase text-slate-950">
              {diff.multipliers[7]}×
            </span>
          </div>
        </div>

        {/* Result Overlay Banner */}
        {lastResult && (phase === 'won' || phase === 'crashed') && (
          <div
            className={`px-4 py-2.5 flex items-center justify-between text-xs font-black ${
              lastResult.won
                ? 'bg-emerald-500/95 text-slate-950'
                : 'bg-rose-600/95 text-white'
            }`}
          >
            <span>{lastResult.text}</span>
            <span className="font-mono text-sm">
              {lastResult.won ? `+₹${lastResult.amount.toFixed(2)}` : `-₹${lastResult.amount.toFixed(0)}`}
            </span>
          </div>
        )}
      </div>

      {/* Controls: Idle Stake Panel OR Live Cash Out / Next Lane Buttons */}
      {phase === 'playing' ? (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy || currentLane < 0}
            onClick={() => void handleCashOut()}
            className="min-h-[56px] rounded-2xl bg-gradient-to-b from-emerald-300 via-emerald-400 to-teal-500 text-slate-950 font-black border-b-[4px] border-teal-800 active:translate-y-[2px] cursor-pointer disabled:opacity-45 flex flex-col items-center justify-center px-2 shadow-[0_8px_20px_-4px_rgba(16,185,129,0.6)]"
          >
            <span className="text-[11px] uppercase flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" />
              Cash Out
            </span>
            <span className="text-base font-mono tabular-nums">
              ₹{currentCashoutPayout.toFixed(2)}
            </span>
          </button>

          <button
            type="button"
            disabled={busy || currentLane >= 7}
            onClick={handleNextStep}
            className="min-h-[56px] rounded-2xl bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#EAB308] text-slate-950 font-black border-b-[4px] border-[#A16207] active:translate-y-[2px] cursor-pointer disabled:opacity-45 flex flex-col items-center justify-center px-2 shadow-[0_8px_20px_-4px_rgba(250,204,21,0.55)]"
          >
            <span className="text-[11px] uppercase flex items-center gap-1">
              Go Next
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
            <span className="text-base font-mono tabular-nums">
              {nextMult.toFixed(nextMult % 1 === 0 ? 1 : 2)}×
            </span>
          </button>
        </div>
      ) : phase === 'won' || phase === 'crashed' ? (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleReset}
            className="w-full min-h-[50px] rounded-2xl bg-gradient-to-b from-amber-300 via-yellow-400 to-orange-500 text-slate-950 font-black text-sm border-b-[4px] border-amber-800 active:translate-y-[2px] cursor-pointer flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again (Dobara Khelo)</span>
          </button>
        </div>
      ) : (
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={diff.multipliers[7]}
          disabled={busy}
          onRecharge={props.onRecharge}
          ctaLabel={busy ? 'Starting...' : `GO · Start Crossing (${diff.multipliers[0]}×)`}
          ctaClass="bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#EAB308] text-slate-950 border-[#A16207] shadow-[0_8px_20px_-4px_rgba(250,204,21,0.55)]"
          ctaIcon={<Play className="w-4 h-4 fill-current" />}
          onAction={() => void handleStartGame()}
          winLabel={`Max Win (${diff.multipliers[7]}×)`}
        />
      )}

      {/* Subtle Sound Hint */}
      <div className="flex items-center justify-between text-[10px] text-slate-300/75 px-1">
        <span className="flex items-center gap-1">
          <Flag className="w-3 h-3 text-amber-300" />
          <span>8 highway lanes · Cash out anytime</span>
        </span>
        <span>Chicken &amp; Car Sounds ON</span>
      </div>

      <ArcadeHistoryBar
        bets={gameBets}
        emptyText="Pehli baar road paar karo!"
        formatPick={(v) => `Chicken Road · ${v}`}
      />
    </FullscreenGameShell>
  );
}
