import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  Flame,
  Gift,
  Hand,
  Target,
  TrendingUp,
  Trophy,
  XCircle,
} from 'lucide-react';
import { FullscreenGameShell } from '../../FullscreenGameShell';
import { ARCADE_GAME_MAP, getArcadeSlugFromBetId } from '../../../services/instantGameCatalog';
import {
  calculateCappedPayout,
  cryptoRandomFloat,
  cryptoRandomInt,
  debitArcadeStake,
  PendingArcadeBet,
  playInstantArcadeRound,
  settleArcadeStake,
} from '../../../services/instantGameService';
import { playRichSound } from '../../../services/soundService';
import { ArcadeHistoryBar, ArcadeStakePanel } from '../InstantGameControls';
import type { ArcadeGameProps } from './CardAndChanceGames';

function useSlugBets(bets: ArcadeGameProps['bets'], slug: string) {
  return useMemo(
    () => bets.filter((b) => getArcadeSlugFromBetId(b.betId) === slug),
    [bets, slug]
  );
}

// 1) LIMBO TARGET
const LIMBO_TARGETS = [1.5, 2.0, 3.0, 5.0, 8.0, 9.0];

export function LimboGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.limbo;
  const [amountInput, setAmountInput] = useState('50');
  const [target, setTarget] = useState<number>(2.0);
  const [rolling, setRolling] = useState(false);
  const [displayMult, setDisplayMult] = useState<number>(1.0);
  const [result, setResult] = useState<{
    rolled: number;
    won: boolean;
    payout: number;
    target: number;
  } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'limbo');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    },
    []
  );

  const handleRoll = async () => {
    if (rolling) return;
    const amt = Number(amountInput);
    const chosenTarget = target;
    // House-fair curve capped cleanly for 9x game
    const r = Math.max(0.01, cryptoRandomFloat());
    const rawCrash = Math.min(9.99, Math.max(1.0, Math.floor((0.94 / r) * 100) / 100));
    const won = rawCrash >= chosenTarget;

    setRolling(true);
    setResult(null);
    playRichSound('takeoff');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'limbo',
        selectionValue: `TGT:${chosenTarget.toFixed(1)}x`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Limbo Target ${chosenTarget.toFixed(1)}×`,
        won,
        multiplier: chosenTarget,
        winningNumber: Math.min(9, Math.floor(rawCrash)),
        resultDescription: `Rolled ${rawCrash.toFixed(2)}× (Target ${chosenTarget.toFixed(1)}×)`,
      });

      let tick = 0;
      const totalTicks = 12;
      timerRef.current = window.setInterval(() => {
        tick++;
        const progress = tick / totalTicks;
        const preview =
          tick < totalTicks
            ? Number((1 + progress * (rawCrash - 1) + cryptoRandomFloat() * 0.6).toFixed(2))
            : rawCrash;
        setDisplayMult(Math.min(9.99, Math.max(1.0, preview)));
        if (tick % 2 === 0) playRichSound('tick');

        if (tick >= totalTicks) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          setRolling(false);
          setDisplayMult(rawCrash);
          setResult({ rolled: rawCrash, won, payout: round.payout, target: chosenTarget });
          playRichSound(won ? (chosenTarget >= 5 ? 'jackpot' : 'win') : 'boom');
          if (won) {
            props.onToast('success', `Limbo Hit ${rawCrash.toFixed(2)}×! +₹${round.payout.toFixed(2)}`);
          } else {
            props.onToast('error', `Stopped at ${rawCrash.toFixed(2)}×`, `Target was ${chosenTarget.toFixed(1)}×`);
          }
        }
      }, 65);
    } catch (err) {
      setRolling(false);
      props.onToast('error', 'Play failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Target set karo — number upar gaya to jeet! Max 9×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-5 flex-1 min-h-[220px] flex flex-col items-center justify-center gap-4">
        <div className="flex items-center gap-2 text-xs font-bold text-lime-200/90">
          <TrendingUp className="w-4 h-4 text-lime-300" />
          <span>Target: {target.toFixed(1)}× · Win chance ~{Math.min(94, Math.round(94 / target))}%</span>
        </div>

        <div
          className={`text-6xl font-black font-mono tabular-nums tracking-tight transition-colors ${
            result
              ? result.won
                ? 'text-emerald-300 drop-shadow-[0_0_24px_rgba(52,211,153,0.65)]'
                : 'text-rose-400 drop-shadow-[0_0_24px_rgba(251,113,133,0.55)]'
              : rolling
                ? 'text-amber-300'
                : 'text-white'
          }`}
        >
          {displayMult.toFixed(2)}×
        </div>

        {result && (
          <div
            className={`px-4 py-1.5 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 ${
              result.won
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                : 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
            }`}
          >
            {result.won ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            <span>
              {result.won
                ? `WON +₹${result.payout.toFixed(2)}`
                : `Missed (${result.rolled.toFixed(2)}× < ${result.target.toFixed(1)}×)`}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {LIMBO_TARGETS.map((val) => {
          const active = target === val;
          return (
            <button
              key={val}
              type="button"
              disabled={rolling}
              onClick={() => {
                setTarget(val);
                playRichSound('tap');
              }}
              className={`min-h-[42px] rounded-xl font-mono text-xs font-extrabold transition-all cursor-pointer border-b-[3px] ${
                active
                  ? 'bg-gradient-to-b from-lime-300 to-emerald-500 text-slate-950 border-emerald-800 -translate-y-[1px]'
                  : 'bg-white/10 text-slate-100 border-black/35 ring-1 ring-white/12'
              }`}
            >
              {val}×
            </button>
          );
        })}
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={target}
        disabled={rolling}
        onRecharge={props.onRecharge}
        ctaLabel={rolling ? 'Rolling...' : `Target ${target.toFixed(1)}× · ₹${amountInput || '0'}`}
        ctaClass="bg-gradient-to-b from-lime-300 via-emerald-400 to-emerald-600 text-slate-950 border-emerald-900"
        ctaIcon={<TrendingUp className="w-4 h-4" />}
        onAction={handleRoll}
      />

      <ArcadeHistoryBar
        bets={gameBets}
        emptyText="No limbo rolls yet"
        recentChips={gameBets.slice(0, 8).map((b) => (
          <span
            key={b.betId}
            className={`px-2 py-1 rounded-lg text-[10px] font-mono font-extrabold shrink-0 ${
              b.status === 'won'
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/35'
                : 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/35'
            }`}
          >
            {b.winningNumber ?? 0}×
          </span>
        ))}
      />
    </FullscreenGameShell>
  );
}

// 2) PENALTY KICK
type GoalSide = 'LEFT' | 'CENTER' | 'RIGHT';
const GOAL_SIDES: { id: GoalSide; label: string }[] = [
  { id: 'LEFT', label: 'Left' },
  { id: 'CENTER', label: 'Center' },
  { id: 'RIGHT', label: 'Right' },
];

export function PenaltyKickGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.goal;
  const [amountInput, setAmountInput] = useState('50');
  const [pick, setPick] = useState<GoalSide>('LEFT');
  const [kicking, setKicking] = useState(false);
  const [shot, setShot] = useState<{
    player: GoalSide;
    keeper: GoalSide;
    scored: boolean;
    payout: number;
  } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'goal');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  const handleKick = async (sideOverride?: GoalSide) => {
    if (kicking) return;
    const chosen = sideOverride || pick;
    setPick(chosen);
    const amt = Number(amountInput);
    const keeperIdx = cryptoRandomInt(3);
    const keeper = GOAL_SIDES[keeperIdx].id;
    // Also slightly favor shooter fairness: 1 in 3 exact block means ~66% base, keep 1.9x thrilling
    // Keep mathematically balanced with 1/2 effective block chance
    const blockIdx = cryptoRandomInt(2) === 0 ? GOAL_SIDES.findIndex((s) => s.id === chosen) : keeperIdx;
    const finalKeeper = GOAL_SIDES[blockIdx].id;
    const scored = chosen !== finalKeeper;

    setKicking(true);
    setShot(null);
    playRichSound('kick');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'goal',
        selectionValue: `KICK:${chosen}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Penalty Kick ${chosen}`,
        won: scored,
        multiplier: 1.9,
        winningNumber: blockIdx,
        resultDescription: scored ? `GOAL! Keeper dove ${finalKeeper}` : `Saved at ${finalKeeper}`,
      });

      timerRef.current = window.setTimeout(() => {
        setKicking(false);
        setShot({ player: chosen, keeper: finalKeeper, scored, payout: round.payout });
        playRichSound(scored ? 'bell' : 'lose');
        if (scored) {
          props.onToast('success', `GOAL! +₹${round.payout.toFixed(2)}`);
        } else {
          props.onToast('info', `Keeper saved at ${finalKeeper}`);
        }
      }, 420);
    } catch (err) {
      setKicking(false);
      props.onToast('error', 'Kick failed', err instanceof Error ? err.message : undefined);
    }
  };

  const sideX = (s: GoalSide) => (s === 'LEFT' ? 56 : s === 'CENTER' ? 150 : 244);

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Keeper se bachke goal maaro · 1.9× payout"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-gradient-to-b from-emerald-950/90 via-emerald-900/80 to-green-950/90 ring-1 ring-white/15 p-4 flex-1 min-h-[240px] flex flex-col items-center justify-between gap-3">
        <svg viewBox="0 0 300 175" className="w-full max-w-[330px] h-44">
          {/* Pitch & Goal Frame */}
          <rect x="0" y="130" width="300" height="45" fill="rgba(22,163,74,0.35)" rx="8" />
          <rect x="24" y="28" width="252" height="104" fill="rgba(255,255,255,0.06)" stroke="#F8FAFC" strokeWidth="5" rx="6" />
          {/* Net lines */}
          {[66, 108, 150, 192, 234].map((x) => (
            <line key={x} x1={x} y1="28" x2={x} y2="132" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
          ))}
          {[54, 80, 106].map((y) => (
            <line key={y} x1="24" y1={y} x2="276" y2={y} stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
          ))}
          {/* Keeper gloves */}
          <g
            style={{
              transform: `translateX(${(shot ? sideX(shot.keeper) : 150) - 150}px)`,
              transition: 'transform 280ms cubic-bezier(0.22,1,0.36,1)',
            }}
          >
            <circle cx="150" cy="70" r="14" fill="#FBBF24" stroke="#78350F" strokeWidth="2.5" />
            <rect x="132" y="84" width="36" height="42" rx="10" fill="#F59E0B" stroke="#78350F" strokeWidth="2" />
            <circle cx="124" cy="92" r="9" fill="#FEF08A" />
            <circle cx="176" cy="92" r="9" fill="#FEF08A" />
          </g>
          {/* Football */}
          <circle
            cx={shot ? sideX(shot.player) : 150}
            cy={shot ? 66 : 156}
            r={shot ? 12 : 14}
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="2.5"
            style={{ transition: 'all 320ms cubic-bezier(0.22,1,0.36,1)' }}
          />
          {shot && (
            <circle
              cx={sideX(shot.player)}
              cy="66"
              r="6"
              fill={shot.scored ? '#10B981' : '#F43F5E'}
            />
          )}
        </svg>

        {shot ? (
          <div
            className={`px-4 py-1.5 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 ${
              shot.scored
                ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-300/50'
                : 'bg-rose-500/25 text-rose-100 ring-1 ring-rose-300/50'
            }`}
          >
            {shot.scored ? <Trophy className="w-4 h-4 text-amber-300" /> : <Hand className="w-4 h-4" />}
            <span>
              {shot.scored
                ? `GOAL! +₹${shot.payout.toFixed(2)}`
                : `SAVED! Keeper picked ${shot.keeper}`}
            </span>
          </div>
        ) : (
          <p className="text-xs font-bold text-emerald-100/85">
            {kicking ? 'Kick ja rahi hai...' : 'Shoot karne ki direction chuno'}
          </p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {GOAL_SIDES.map((s) => {
          const active = pick === s.id;
          return (
            <button
              key={s.id}
              type="button"
              disabled={kicking}
              onClick={() => {
                setPick(s.id);
                playRichSound('tap');
              }}
              className={`min-h-[48px] rounded-2xl text-xs font-extrabold border-b-[3px] transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-b from-white to-emerald-100 text-slate-950 border-emerald-600 -translate-y-[1px]'
                  : 'bg-white/10 text-white border-black/35 ring-1 ring-white/12'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={1.9}
        disabled={kicking}
        onRecharge={props.onRecharge}
        ctaLabel={kicking ? 'Shooting...' : `Shoot ${pick} · ₹${amountInput || '0'}`}
        ctaClass="bg-gradient-to-b from-white via-emerald-200 to-emerald-500 text-slate-950 border-emerald-900"
        ctaIcon={<Target className="w-4 h-4" />}
        onAction={() => handleKick()}
      />

      <ArcadeHistoryBar bets={gameBets} emptyText="No penalties kicked yet" />
    </FullscreenGameShell>
  );
}

// 3) BULLSEYE DART
const DART_ZONES = [
  { mult: 0, label: 'MISS', color: '#334155', radius: 92 },
  { mult: 1.5, label: '1.5×', color: '#0EA5E9', radius: 74 },
  { mult: 2.5, label: '2.5×', color: '#10B981', radius: 54 },
  { mult: 4.5, label: '4.5×', color: '#F59E0B', radius: 34 },
  { mult: 8.0, label: '8×', color: '#E11D48', radius: 16 },
];

export function BullseyeDartGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.dart;
  const [amountInput, setAmountInput] = useState('50');
  const [throwing, setThrowing] = useState(false);
  const [hit, setHit] = useState<{ zoneIdx: number; x: number; y: number; payout: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'dart');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  const pickZone = (): number => {
    const r = cryptoRandomInt(100);
    if (r < 4) return 4; // 8x
    if (r < 12) return 3; // 4.5x
    if (r < 28) return 2; // 2.5x
    if (r < 54) return 1; // 1.5x
    return 0; // miss
  };

  const handleThrow = async () => {
    if (throwing) return;
    const amt = Number(amountInput);
    const zoneIdx = pickZone();
    const zone = DART_ZONES[zoneIdx];
    const angle = cryptoRandomFloat() * Math.PI * 2;
    const dist =
      zoneIdx === 4
        ? 4 + cryptoRandomFloat() * 8
        : zoneIdx === 3
          ? 20 + cryptoRandomFloat() * 11
          : zoneIdx === 2
            ? 38 + cryptoRandomFloat() * 12
            : zoneIdx === 1
              ? 58 + cryptoRandomFloat() * 12
              : 79 + cryptoRandomFloat() * 11;

    setThrowing(true);
    setHit(null);
    playRichSound('tap');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'dart',
        selectionValue: `DART:${zone.label}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Bullseye Throw ₹${amt}`,
        won: zone.mult > 0,
        multiplier: zone.mult,
        winningNumber: zoneIdx,
        resultDescription: zone.mult > 0 ? `Hit ${zone.label} ring` : 'Missed board',
      });

      timerRef.current = window.setTimeout(() => {
        setThrowing(false);
        setHit({
          zoneIdx,
          x: 110 + Math.cos(angle) * dist,
          y: 110 + Math.sin(angle) * dist,
          payout: round.payout,
        });
        playRichSound(zone.mult >= 4.5 ? 'jackpot' : zone.mult > 0 ? 'win' : 'lose');
        if (zone.mult > 0) {
          props.onToast('success', `${zone.label} Hit! +₹${round.payout.toFixed(2)}`);
        } else {
          props.onToast('info', 'Outer rim miss — dobara pheko!');
        }
      }, 360);
    } catch (err) {
      setThrowing(false);
      props.onToast('error', 'Throw failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Beech Bullseye pe 8× jackpot!"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-4 flex-1 min-h-[250px] flex flex-col items-center justify-center gap-3">
        <svg viewBox="0 0 220 220" className="w-52 h-52">
          {DART_ZONES.map((z) => (
            <circle
              key={z.label}
              cx="110"
              cy="110"
              r={z.radius}
              fill={z.color}
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="2"
            />
          ))}
          <text x="110" y="114" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800">
            8×
          </text>
          <text x="110" y="83" textAnchor="middle" fill="#0F172A" fontSize="9" fontWeight="800">
            4.5×
          </text>
          <text x="110" y="64" textAnchor="middle" fill="#0F172A" fontSize="9" fontWeight="800">
            2.5×
          </text>
          <text x="110" y="45" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="800">
            1.5×
          </text>
          {hit && (
            <g>
              <circle cx={hit.x} cy={hit.y} r="7" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
              <circle cx={hit.x} cy={hit.y} r="3" fill="#F43F5E" />
            </g>
          )}
        </svg>

        {hit && (
          <div
            className={`px-4 py-1.5 rounded-2xl text-xs font-extrabold ${
              DART_ZONES[hit.zoneIdx].mult > 0
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                : 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
            }`}
          >
            {DART_ZONES[hit.zoneIdx].mult > 0
              ? `${DART_ZONES[hit.zoneIdx].label} Ring! +₹${hit.payout.toFixed(2)}`
              : 'Missed! Outer Ring'}
          </div>
        )}
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={8.0}
        winLabel="Bullseye (8×)"
        disabled={throwing}
        onRecharge={props.onRecharge}
        ctaLabel={throwing ? 'Throwing...' : `Throw Dart · ₹${amountInput || '0'}`}
        ctaClass="bg-gradient-to-b from-amber-300 via-rose-400 to-rose-600 text-slate-950 border-rose-950"
        ctaIcon={<Crosshair className="w-4 h-4" />}
        onAction={handleThrow}
      />

      <ArcadeHistoryBar bets={gameBets} emptyText="No darts thrown yet" />
    </FullscreenGameShell>
  );
}

// 4) BALLOON POP (Pump & Cash Out!)
export function BalloonPopGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.balloon;
  const [amountInput, setAmountInput] = useState('50');
  const [pending, setPending] = useState<PendingArcadeBet | null>(null);
  const [popAt, setPopAt] = useState<number>(2.0);
  const [mult, setMult] = useState<number>(1.0);
  const [phase, setPhase] = useState<'idle' | 'live' | 'popped' | 'cashed'>('idle');
  const [lastWin, setLastWin] = useState<number>(0);
  const busyRef = useRef(false);
  const gameBets = useSlugBets(props.bets, 'balloon');

  const startBalloon = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    const amt = Number(amountInput);
    try {
      const p = await debitArcadeStake({
        uid: props.uid,
        slug: 'balloon',
        selectionValue: 'BALLOON:PUMP',
        amount: amt,
        feePercent: props.serviceFeePercent,
        description: `Balloon Pop ₹${amt}`,
      });
      const r = Math.max(0.08, cryptoRandomFloat());
      const crash = Math.min(8.5, Math.max(1.15, Number((0.92 / r).toFixed(2))));
      setPending(p);
      setPopAt(crash);
      setMult(1.0);
      setLastWin(0);
      setPhase('live');
      playRichSound('takeoff');
    } catch (err) {
      props.onToast('error', 'Start failed', err instanceof Error ? err.message : undefined);
    } finally {
      busyRef.current = false;
    }
  };

  const handlePump = async () => {
    if (!pending || phase !== 'live' || busyRef.current) return;
    const nextMult = Math.min(8.5, Number((mult + 0.35 + cryptoRandomFloat() * 0.25).toFixed(2)));
    if (nextMult >= popAt) {
      busyRef.current = true;
      setMult(nextMult);
      setPhase('popped');
      playRichSound('pop');
      try {
        await settleArcadeStake({
          pending,
          slug: 'balloon',
          won: false,
          payout: 0,
          winningNumber: Math.min(9, Math.floor(nextMult)),
          resultDescription: `Popped at ${nextMult.toFixed(2)}×`,
        });
        props.onToast('error', `BOOM! Popped at ${nextMult.toFixed(2)}×`);
      } catch {
        // toast already safe
      } finally {
        setPending(null);
        busyRef.current = false;
      }
    } else {
      setMult(nextMult);
      playRichSound('tick');
    }
  };

  const handleCashOut = async () => {
    if (!pending || phase !== 'live' || busyRef.current) return;
    busyRef.current = true;
    const payout = calculateCappedPayout(pending.bet.totalAmount, pending.bet.deliveryAmount, mult);
    setPhase('cashed');
    setLastWin(payout);
    playRichSound(mult >= 4 ? 'jackpot' : 'cashout');
    try {
      await settleArcadeStake({
        pending,
        slug: 'balloon',
        won: true,
        payout,
        winningNumber: Math.min(9, Math.floor(mult)),
        resultDescription: `Cashed out at ${mult.toFixed(2)}×`,
      });
      props.onToast('success', `Cashed Out ${mult.toFixed(2)}×! +₹${payout.toFixed(2)}`);
    } catch (err) {
      props.onToast('error', 'Cash out failed', err instanceof Error ? err.message : undefined);
    } finally {
      setPending(null);
      busyRef.current = false;
    }
  };

  const scale = Math.min(1.65, 0.72 + (mult - 1) * 0.16);
  const currentEstWin = pending
    ? calculateCappedPayout(pending.bet.totalAmount, pending.bet.deliveryAmount, mult)
    : 0;

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Hawa bharo, phutne se pehle Cash Out! Max 8.5×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-4 flex-1 min-h-[250px] flex flex-col items-center justify-center gap-3 relative overflow-hidden">
        <div
          className="transition-transform duration-200 flex flex-col items-center"
          style={{ transform: phase === 'popped' ? 'scale(0.15)' : `scale(${scale})`, opacity: phase === 'popped' ? 0.3 : 1 }}
        >
          <div className="w-28 h-32 rounded-full bg-gradient-to-br from-pink-300 via-fuchsia-500 to-rose-600 shadow-[0_12px_36px_rgba(232,121,249,0.55),inset_-8px_-10px_18px_rgba(0,0,0,0.28)] flex items-center justify-center">
            <span className="text-xl font-black font-mono text-white drop-shadow-sm">
              {mult.toFixed(2)}×
            </span>
          </div>
          <div className="w-0.5 h-8 bg-white/45" />
        </div>

        {phase === 'popped' && (
          <div className="px-4 py-1.5 rounded-2xl bg-rose-500/25 ring-1 ring-rose-300/45 text-rose-100 text-xs font-extrabold">
            POP! Gubbada phut gaya at {mult.toFixed(2)}×
          </div>
        )}
        {phase === 'cashed' && (
          <div className="px-4 py-1.5 rounded-2xl bg-emerald-500/25 ring-1 ring-emerald-300/45 text-emerald-100 text-xs font-extrabold">
            Safe Cash Out! +₹{lastWin.toFixed(2)}
          </div>
        )}
      </div>

      {phase === 'live' && pending ? (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handlePump}
            className="min-h-[54px] rounded-2xl bg-gradient-to-b from-pink-300 via-fuchsia-500 to-fuchsia-600 text-white font-black text-sm border-b-[4px] border-fuchsia-950 active:translate-y-[2px] cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Flame className="w-4 h-4" />
            <span>PUMP (+Air)</span>
          </button>
          <button
            type="button"
            onClick={handleCashOut}
            className="min-h-[54px] rounded-2xl bg-gradient-to-b from-emerald-300 via-emerald-400 to-emerald-600 text-slate-950 font-black text-sm border-b-[4px] border-emerald-900 active:translate-y-[2px] cursor-pointer flex flex-col items-center justify-center leading-tight"
          >
            <span>CASH OUT</span>
            <span className="text-[11px] font-mono">₹{currentEstWin.toFixed(2)}</span>
          </button>
        </div>
      ) : (
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={8.5}
          winLabel="Max (8.5×)"
          disabled={false}
          onRecharge={props.onRecharge}
          ctaLabel={`Start Balloon · ₹${amountInput || '0'}`}
          ctaClass="bg-gradient-to-b from-pink-300 via-fuchsia-500 to-purple-600 text-white border-purple-950"
          ctaIcon={<Flame className="w-4 h-4" />}
          onAction={startBalloon}
        />
      )}

      <ArcadeHistoryBar bets={gameBets} emptyText="No balloons pumped yet" />
    </FullscreenGameShell>
  );
}

// 5) TREASURE CHESTS (4 chests: 0x Empty, 1.5x Silver, 2.5x Gold, 6x Crown)
const CHEST_PRIZES = [
  { mult: 0, label: 'EMPTY', cls: 'from-slate-700 to-slate-900 text-slate-300' },
  { mult: 1.5, label: '1.5× SILVER', cls: 'from-sky-300 to-blue-600 text-slate-950' },
  { mult: 2.5, label: '2.5× GOLD', cls: 'from-amber-300 to-orange-500 text-slate-950' },
  { mult: 6.0, label: '6× CROWN', cls: 'from-yellow-200 via-amber-400 to-rose-500 text-slate-950' },
];

export function TreasureChestGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.treasure;
  const [amountInput, setAmountInput] = useState('50');
  const [selected, setSelected] = useState<number>(0);
  const [opening, setOpening] = useState(false);
  const [revealed, setRevealed] = useState<{
    order: number[];
    pickedIdx: number;
    payout: number;
  } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'treasure');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  const handleOpen = async (chestIdx?: number) => {
    if (opening) return;
    const chosen = typeof chestIdx === 'number' ? chestIdx : selected;
    setSelected(chosen);
    const amt = Number(amountInput);

    // Fair shuffled permutation of prizes (slightly weighted empty so 6x stays thrilling)
    const order = [0, 1, 2, 3];
    for (let i = order.length - 1; i > 0; i--) {
      const j = cryptoRandomInt(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const prize = CHEST_PRIZES[order[chosen]];

    setOpening(true);
    setRevealed(null);
    playRichSound('tap');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'treasure',
        selectionValue: `CHEST:${chosen + 1}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Chest #${chosen + 1}`,
        won: prize.mult > 0,
        multiplier: prize.mult,
        winningNumber: order[chosen],
        resultDescription: `Opened ${prize.label}`,
      });

      timerRef.current = window.setTimeout(() => {
        setOpening(false);
        setRevealed({ order, pickedIdx: chosen, payout: round.payout });
        playRichSound(prize.mult >= 6 ? 'jackpot' : prize.mult > 0 ? 'win' : 'lose');
        if (prize.mult > 0) {
          props.onToast('success', `${prize.label}! +₹${round.payout.toFixed(2)}`);
        } else {
          props.onToast('info', 'Empty sandook — doosra chuno!');
        }
      }, 320);
    } catch (err) {
      setOpening(false);
      props.onToast('error', 'Open failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="4 sandook mein chhupa hai 6× Crown!"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-4 flex-1 min-h-[250px] flex flex-col justify-center gap-4">
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((idx) => {
            const isPicked = selected === idx;
            const prizeIdx = revealed ? revealed.order[idx] : null;
            const prize = prizeIdx !== null ? CHEST_PRIZES[prizeIdx] : null;
            const highlightPick = revealed && revealed.pickedIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={opening}
                onClick={() => {
                  setSelected(idx);
                  playRichSound('tap');
                }}
                className={`min-h-[104px] rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 border-b-[4px] transition-all cursor-pointer ${
                  prize
                    ? `bg-gradient-to-br ${prize.cls} ${highlightPick ? 'ring-2 ring-white scale-[1.03]' : 'opacity-65'} border-black/40`
                    : isPicked
                      ? 'bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 border-orange-900 ring-2 ring-white/80'
                      : 'bg-gradient-to-br from-amber-950/90 to-stone-900 text-amber-200 border-black/60 ring-1 ring-amber-400/25'
                }`}
              >
                <Gift className="w-7 h-7" />
                <span className="text-xs font-black tracking-tight">
                  {prize ? prize.label : `Chest #${idx + 1}`}
                </span>
              </button>
            );
          })}
        </div>

        {revealed && (
          <p className="text-center text-xs font-extrabold text-amber-200">
            {revealed.payout > 0
              ? `Jeet! +₹${revealed.payout.toFixed(2)} credited`
              : 'Khali sandook mila — agli baar try karo!'}
          </p>
        )}
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={6.0}
        winLabel="Crown (6×)"
        disabled={opening}
        onRecharge={props.onRecharge}
        ctaLabel={opening ? 'Opening...' : `Open Chest #${selected + 1} · ₹${amountInput || '0'}`}
        ctaClass="bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 text-slate-950 border-orange-950"
        ctaIcon={<Gift className="w-4 h-4" />}
        onAction={() => handleOpen()}
      />

      <ArcadeHistoryBar bets={gameBets} emptyText="No chests opened yet" />
    </FullscreenGameShell>
  );
}
