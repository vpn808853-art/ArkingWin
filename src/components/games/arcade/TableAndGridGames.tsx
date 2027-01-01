import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Dices,
  DoorOpen,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { FullscreenGameShell } from '../../FullscreenGameShell';
import { ARCADE_GAME_MAP, getArcadeSlugFromBetId } from '../../../services/instantGameCatalog';
import {
  calculateCappedPayout,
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

// 1) PLINKO DROP (7 buckets: 9x, 3x, 1.5x, 0.5x, 1.5x, 3x, 9x)
const PLINKO_BUCKETS = [9.0, 3.0, 1.5, 0.5, 1.5, 3.0, 9.0];
const PLINKO_WEIGHTS = [1, 4, 14, 22, 14, 4, 1]; // total 60
function pickPlinkoBucket(): number {
  let r = cryptoRandomInt(60);
  for (let i = 0; i < PLINKO_WEIGHTS.length; i++) {
    if (r < PLINKO_WEIGHTS[i]) return i;
    r -= PLINKO_WEIGHTS[i];
  }
  return 3;
}

export function PlinkoGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.plinko;
  const [amountInput, setAmountInput] = useState('50');
  const [dropping, setDropping] = useState(false);
  const [ballPos, setBallPos] = useState<{ x: number; y: number } | null>(null);
  const [hitBucket, setHitBucket] = useState<number | null>(null);
  const [result, setResult] = useState<{ mult: number; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'plinko');

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  const handleDrop = async () => {
    if (dropping) return;
    const amt = Number(amountInput);
    const bucket = pickPlinkoBucket();
    const mult = PLINKO_BUCKETS[bucket];
    const won = mult >= 1;
    setDropping(true);
    setHitBucket(null);
    setResult(null);
    playRichSound('tap');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'plinko',
        selectionValue: `DROP:${mult}x`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Plinko Drop ₹${amt}`,
        won: mult > 0,
        multiplier: mult,
        winningNumber: bucket,
        resultDescription: `Bucket ${mult}x`,
      });

      const targetX = 24 + bucket * 42;
      let step = 0;
      const steps = 8;
      timerRef.current = window.setInterval(() => {
        step++;
        const progress = step / steps;
        const jitter = step < steps ? (cryptoRandomInt(3) - 1) * 18 * (1 - progress) : 0;
        const x = Math.max(20, Math.min(280, 150 + (targetX - 150) * progress + jitter));
        const y = 20 + progress * 155;
        setBallPos({ x, y });
        playRichSound('tick');
        if (step >= steps) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          setDropping(false);
          setHitBucket(bucket);
          setResult({ mult, payout: round.payout, stake: amt });
          playRichSound(mult >= 5 ? 'jackpot' : won ? 'win' : 'lose');
          if (mult >= 1.5) props.onToast('success', `Plinko ${mult}×! +₹${round.payout.toFixed(2)}`);
          else props.onToast('info', `Landed in ${mult}× bucket`);
        }
      }, 120);
    } catch (err) {
      setDropping(false);
      props.onToast('error', 'Drop failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="Pegs se guzar kar bucket jeeto · Max 9×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-4 flex-1 min-h-[270px] flex flex-col items-center justify-between">
        <svg viewBox="0 0 300 190" className="w-full max-w-[320px] h-48">
          {[0, 1, 2, 3, 4, 5].map((row) =>
            Array.from({ length: row + 2 }).map((_, col) => {
              const cx = 150 - ((row + 1) * 28) / 2 + col * 28;
              const cy = 28 + row * 24;
              return <circle key={`${row}-${col}`} cx={cx} cy={cy} r="4" fill="rgba(226,232,240,0.75)" />;
            })
          )}
          {ballPos && (
            <circle cx={ballPos.x} cy={ballPos.y} r="8" fill="#FBBF24" stroke="#FFFBEB" strokeWidth="2" />
          )}
        </svg>

        <div className="grid grid-cols-7 gap-1 w-full max-w-[320px]">
          {PLINKO_BUCKETS.map((m, i) => (
            <div
              key={i}
              className={`rounded-lg py-2 text-center text-[10px] font-black font-mono transition-all ${
                hitBucket === i ? 'scale-110 ring-2 ring-white' : ''
              } ${
                m >= 9
                  ? 'bg-amber-400 text-slate-950'
                  : m >= 3
                    ? 'bg-emerald-500 text-slate-950'
                    : m >= 1.5
                      ? 'bg-sky-500 text-white'
                      : 'bg-rose-600/80 text-white'
              }`}
            >
              {m}×
            </div>
          ))}
        </div>

        <p className="text-xs font-extrabold mt-2 min-h-[18px] text-slate-100">
          {result
            ? `Landed ${result.mult}× · Returned ₹${result.payout.toFixed(2)}`
            : dropping
              ? 'Ball gir rahi hai...'
              : 'Drop Ball dabao aur 9× bucket pakdo'}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={9}
          winLabel="Max (9×)"
          disabled={dropping}
          onRecharge={props.onRecharge}
          onAction={handleDrop}
          ctaIcon={<Sparkles className="w-4 h-4" />}
          ctaLabel={dropping ? 'Dropping...' : `Drop Ball · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-cyan-300 to-blue-600 text-slate-950 border-b-blue-950"
        />
        <ArcadeHistoryBar bets={dropping ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 2) DRAGON TOWER (4 floors, 3 doors each, 1 trap door per floor)
const TOWER_MULTS = [1.0, 1.4, 2.1, 3.4, 6.0];
export function DragonTowerGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.tower;
  const [amountInput, setAmountInput] = useState('50');
  const [floor, setFloor] = useState(0); // 0..4
  const [status, setStatus] = useState<'idle' | 'playing' | 'won' | 'lost'>('idle');
  const [traps, setTraps] = useState<number[]>([]);
  const [picks, setPicks] = useState<number[]>([]);
  const [pending, setPending] = useState<PendingArcadeBet | null>(null);
  const [lastWin, setLastWin] = useState(0);
  const gameBets = useSlugBets(props.bets, 'tower');

  const startTower = async () => {
    if (status === 'playing') return;
    playRichSound('bet');
    try {
      const p = await debitArcadeStake({
        uid: props.uid,
        slug: 'tower',
        selectionValue: 'TOWER:4F',
        amount: Number(amountInput),
        feePercent: props.serviceFeePercent,
        description: `Tower ₹${amountInput}`,
      });
      setTraps([cryptoRandomInt(3), cryptoRandomInt(3), cryptoRandomInt(3), cryptoRandomInt(3)]);
      setPicks([]);
      setFloor(0);
      setPending(p);
      setLastWin(0);
      setStatus('playing');
    } catch (err) {
      props.onToast('error', 'Start failed', err instanceof Error ? err.message : undefined);
    }
  };

  const finishTower = async (won: boolean, exitFloor: number) => {
    if (!pending) return;
    const mult = TOWER_MULTS[exitFloor];
    const payout = won
      ? calculateCappedPayout(pending.bet.totalAmount, pending.bet.deliveryAmount, mult)
      : 0;
    const cur = pending;
    setPending(null);
    setStatus(won ? 'won' : 'lost');
    setLastWin(payout);
    playRichSound(won ? (exitFloor === 4 ? 'jackpot' : 'cashout') : 'boom');
    await settleArcadeStake({
      pending: cur,
      slug: 'tower',
      won,
      payout,
      winningNumber: exitFloor,
      resultDescription: won ? `Floor ${exitFloor} (${mult}x)` : `Trap at floor ${exitFloor + 1}`,
    });
    if (won) props.onToast('success', `Tower Cashout ${mult}×! +₹${payout.toFixed(2)}`);
    else props.onToast('info', 'Trap door mil gaya — Dobara chadhna!');
  };

  const pickDoor = (f: number, d: number) => {
    if (status !== 'playing' || f !== floor) return;
    const nextPicks = [...picks, d];
    setPicks(nextPicks);
    if (traps[f] === d) {
      void finishTower(false, f);
      return;
    }
    const nextFloor = f + 1;
    setFloor(nextFloor);
    playRichSound('win');
    if (nextFloor >= 4) {
      void finishTower(true, 4);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="4 Manzil · 1 Trap Door · Max 6.0×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-4 flex-1 min-h-[260px] flex flex-col justify-center gap-2">
        {[3, 2, 1, 0].map((f) => {
          const isCurrent = status === 'playing' && f === floor;
          const isDone = f < floor || status === 'won' || status === 'lost';
          return (
            <div key={f} className="flex items-center gap-2">
              <span className="w-11 text-[11px] font-black font-mono text-amber-300 shrink-0">
                {TOWER_MULTS[f + 1]}×
              </span>
              <div className="grid grid-cols-3 gap-2 flex-1">
                {[0, 1, 2].map((d) => {
                  const wasPicked = picks[f] === d;
                  const isTrap = isDone && traps[f] === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={!isCurrent}
                      onClick={() => pickDoor(f, d)}
                      className={`h-12 rounded-xl flex items-center justify-center border-b-[3px] transition-all cursor-pointer ${
                        isCurrent
                          ? 'bg-gradient-to-b from-violet-500 to-purple-700 border-purple-950 ring-1 ring-amber-300/60 hover:brightness-110'
                          : isDone && isTrap
                            ? 'bg-rose-600 border-rose-950 text-white'
                            : isDone && wasPicked
                              ? 'bg-emerald-500 border-emerald-900 text-slate-950'
                              : 'bg-white/10 border-black/30 text-slate-300 opacity-70'
                      }`}
                    >
                      {isDone && isTrap ? (
                        <XCircle className="w-5 h-5" />
                      ) : isDone && wasPicked ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <DoorOpen className="w-4 h-4" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <p className="text-xs font-extrabold text-center text-slate-200 mt-1">
          {status === 'won'
            ? `JEET GAYE! +₹${lastWin.toFixed(2)}`
            : status === 'lost'
              ? 'Trap hit! Try again'
              : status === 'playing'
                ? `Floor ${floor + 1} ka safe door chuno`
                : 'Start dabao aur tower chadho'}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        {status === 'playing' ? (
          <button
            type="button"
            disabled={floor === 0}
            onClick={() => void finishTower(true, floor)}
            className="w-full min-h-[52px] rounded-2xl bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 font-black text-sm border-b-[4px] border-teal-900 cursor-pointer disabled:opacity-50"
          >
            {floor === 0 ? 'Pick Floor 1 door...' : `CASH OUT ${TOWER_MULTS[floor]}×`}
          </button>
        ) : (
          <ArcadeStakePanel
            amountInput={amountInput}
            onAmountChange={setAmountInput}
            balance={props.balance}
            serviceFeePercent={props.serviceFeePercent}
            multiplier={6}
            winLabel="Top (6×)"
            disabled={false}
            onRecharge={props.onRecharge}
            onAction={startTower}
            ctaLabel={`Climb Tower · ₹${Number(amountInput) || 0}`}
            ctaClass="bg-gradient-to-b from-violet-400 to-purple-700 text-white border-b-purple-950"
          />
        )}
        <ArcadeHistoryBar bets={status === 'playing' ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 3) LUCKY KENO (Pick 3 of 12; Draw 4 -> 1/2/3 match = 1.2x / 3.5x / 9x)
export function LuckyKenoGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.keno;
  const [picks, setPicks] = useState<number[]>([2, 7, 11]);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [amountInput, setAmountInput] = useState('50');
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState<{ hits: number; mult: number; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'keno');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const togglePick = (n: number) => {
    if (playing) return;
    playRichSound('tap');
    setPicks((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= 3) return [...prev.slice(1), n];
      return [...prev, n];
    });
  };

  const handleDraw = async () => {
    if (playing || picks.length !== 3) {
      props.onToast('warning', '3 number chuno!');
      return;
    }
    const amt = Number(amountInput);
    const pool = Array.from({ length: 12 }, (_, i) => i + 1);
    const out: number[] = [];
    for (let i = 0; i < 4; i++) {
      const idx = cryptoRandomInt(pool.length);
      out.push(pool.splice(idx, 1)[0]);
    }
    const hits = picks.filter((p) => out.includes(p)).length;
    const mult = hits === 3 ? 9.0 : hits === 2 ? 3.5 : hits === 1 ? 1.2 : 0;
    const won = mult > 0;
    setPlaying(true);
    setDrawn([]);
    setResult(null);
    playRichSound('spin');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'keno',
        selectionValue: `${picks.join('-')}:${hits}H`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Keno ${picks.join(',')}`,
        won,
        multiplier: mult,
        winningNumber: hits,
        resultDescription: `${hits} matches (${mult}x)`,
      });
      timerRef.current = window.setTimeout(() => {
        setDrawn(out);
        setPlaying(false);
        setResult({ hits, mult, payout: round.payout, stake: amt });
        playRichSound(hits === 3 ? 'jackpot' : won ? 'win' : 'lose');
        if (won) props.onToast('success', `${hits} Match! ${mult}× (+₹${round.payout.toFixed(2)})`);
        else props.onToast('info', '0 Match — Phir try karein!');
      }, 650);
    } catch (err) {
      setPlaying(false);
      props.onToast('error', 'Draw failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="1 Match 1.2× · 2 Match 3.5× · 3 Match 9×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-4 flex-1 min-h-[250px] flex flex-col justify-center gap-3">
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
            const isPicked = picks.includes(n);
            const isDrawn = drawn.includes(n);
            const isHit = isPicked && isDrawn;
            return (
              <button
                key={n}
                type="button"
                onClick={() => togglePick(n)}
                className={`h-14 rounded-2xl font-mono font-black text-base border-b-[4px] transition-all cursor-pointer ${
                  isHit
                    ? 'bg-amber-400 text-slate-950 border-amber-800 scale-105 ring-2 ring-white'
                    : isDrawn
                      ? 'bg-emerald-500/80 text-slate-950 border-emerald-900'
                      : isPicked
                        ? 'bg-teal-400 text-slate-950 border-teal-800'
                        : 'bg-white/10 text-white border-black/30'
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
        <p className="text-xs font-extrabold text-center text-slate-200 min-h-[20px]">
          {result
            ? result.hits > 0
              ? `${result.hits} Matches! Won +₹${result.payout.toFixed(2)}`
              : `No match · Drawn: ${drawn.join(', ')}`
            : `Selected: ${picks.join(', ')} (${picks.length}/3)`}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={9}
          winLabel="3 Match (9×)"
          disabled={playing || picks.length !== 3}
          onRecharge={props.onRecharge}
          onAction={handleDraw}
          ctaLabel={playing ? 'Drawing...' : `Draw 4 Balls · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-teal-300 to-emerald-600 text-slate-950 border-b-emerald-950"
        />
        <ArcadeHistoryBar bets={playing ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 4) SINGLE DIE · ODD / EVEN / EXACT (2x / 5.5x)
export function SingleDieGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.hilo_dice;
  const [pick, setPick] = useState<string>('odd');
  const [amountInput, setAmountInput] = useState('50');
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState(6);
  const [result, setResult] = useState<{ won: boolean; num: number; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'hilo_dice');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const mult = pick === 'odd' || pick === 'even' ? 2.0 : 5.5;

  const handleRoll = async () => {
    if (rolling) return;
    const amt = Number(amountInput);
    const num = cryptoRandomInt(6) + 1;
    const won =
      pick === 'odd' ? num % 2 === 1 : pick === 'even' ? num % 2 === 0 : Number(pick) === num;
    setRolling(true);
    setResult(null);
    playRichSound('flip');
    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'hilo_dice',
        selectionValue: `${pick.toUpperCase()}:${num}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Die ${pick} ₹${amt}`,
        won,
        multiplier: mult,
        winningNumber: num,
        resultDescription: `Rolled ${num}`,
      });
      timerRef.current = window.setTimeout(() => {
        setFace(num);
        setRolling(false);
        setResult({ won, num, payout: round.payout, stake: amt });
        playRichSound(won ? (mult > 2 ? 'jackpot' : 'win') : 'lose');
        if (won) props.onToast('success', `Dice ${num}! +₹${round.payout.toFixed(2)}`);
        else props.onToast('info', `Dice aaya ${num}`);
      }, 650);
    } catch (err) {
      setRolling(false);
      props.onToast('error', 'Roll failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="Odd/Even 2× · Exact 1–6 = 5.5×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-5 flex-1 min-h-[220px] flex flex-col items-center justify-center gap-4">
        <div className={`w-28 h-28 rounded-3xl bg-gradient-to-br from-amber-100 via-amber-300 to-orange-500 border-b-[6px] border-amber-800 flex items-center justify-center text-6xl font-black text-slate-950 font-mono shadow-xl ${rolling ? 'animate-bounce rotate-12' : ''}`}>
          {face}
        </div>
        <p className="text-xs font-extrabold text-slate-200 min-h-[20px]">
          {rolling ? 'Rolling...' : result ? (result.won ? `Rolled ${result.num}! +₹${result.payout.toFixed(2)}` : `Rolled ${result.num} · -₹${result.stake.toFixed(0)}`) : 'Odd, Even ya exact number chuno'}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          {(['odd', 'even'] as const).map((p) => (
            <button key={p} type="button" onClick={() => setPick(p)} className={`min-h-[44px] rounded-xl font-black text-xs uppercase border-b-[3px] cursor-pointer ${pick === p ? 'bg-amber-400 text-slate-950 border-amber-700' : 'bg-white/10 text-white border-black/30'}`}>
              {p} · 2×
            </button>
          ))}
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button key={n} type="button" onClick={() => setPick(String(n))} className={`min-h-[38px] rounded-xl font-mono font-black text-sm border-b-[3px] cursor-pointer ${pick === String(n) ? 'bg-emerald-400 text-slate-950 border-emerald-800' : 'bg-white/10 text-white border-black/30'}`}>
              {n}
            </button>
          ))}
        </div>
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={mult}
          disabled={rolling}
          onRecharge={props.onRecharge}
          onAction={handleRoll}
          ctaIcon={<Dices className="w-4 h-4" />}
          ctaLabel={`Roll Die · ${pick.toUpperCase()} · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 border-b-amber-800"
        />
        <ArcadeHistoryBar bets={rolling ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 5) TRIPLE DICE (SIC BO) — Small 3-10 (2x) / Triple (8.5x) / Big 11-18 (2x)
export function TripleDiceGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.triple_dice;
  const [pick, setPick] = useState<'small' | 'triple' | 'big'>('big');
  const [amountInput, setAmountInput] = useState('50');
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<[number, number, number]>([4, 5, 6]);
  const [result, setResult] = useState<{ won: boolean; sum: number; isTriple: boolean; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'triple_dice');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);
  const mult = pick === 'triple' ? 8.5 : 2.0;

  const handleRoll = async () => {
    if (rolling) return;
    const amt = Number(amountInput);
    const d: [number, number, number] = [cryptoRandomInt(6) + 1, cryptoRandomInt(6) + 1, cryptoRandomInt(6) + 1];
    const sum = d[0] + d[1] + d[2];
    const isTriple = d[0] === d[1] && d[1] === d[2];
    const won = pick === 'triple' ? isTriple : pick === 'small' ? sum <= 10 : sum >= 11;
    setRolling(true);
    setResult(null);
    playRichSound('flip');
    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'triple_dice',
        selectionValue: `${pick.toUpperCase()}:${sum}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `3 Dice ${pick} ₹${amt}`,
        won,
        multiplier: mult,
        winningNumber: sum % 10,
        resultDescription: `${d.join('+')}=${sum}`,
      });
      timerRef.current = window.setTimeout(() => {
        setDice(d);
        setRolling(false);
        setResult({ won, sum, isTriple, payout: round.payout, stake: amt });
        playRichSound(won ? (isTriple ? 'jackpot' : 'win') : 'lose');
        if (won) props.onToast('success', `Sum ${sum}! +₹${round.payout.toFixed(2)}`);
        else props.onToast('info', `${d.join(' + ')} = ${sum}`);
      }, 750);
    } catch (err) {
      setRolling(false);
      props.onToast('error', 'Roll failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="Chhota 2× · Triple 8.5× · Bada 2×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-5 flex-1 min-h-[220px] flex flex-col items-center justify-center gap-4">
        <div className="flex items-center gap-3">
          {dice.map((v, i) => (
            <div key={i} className={`w-20 h-20 rounded-2xl bg-gradient-to-br from-white via-pink-100 to-rose-200 border-b-[5px] border-rose-400 flex items-center justify-center text-4xl font-black font-mono text-slate-950 shadow-xl ${rolling ? 'animate-bounce' : ''}`}>
              {v}
            </div>
          ))}
        </div>
        <p className="text-xs font-extrabold text-slate-100">
          {rolling ? 'Rolling 3 dice...' : result ? `${dice.join(' + ')} = ${result.sum}${result.isTriple ? ' (TRIPLE!)' : ''} · ${result.won ? `+₹${result.payout.toFixed(2)}` : `-₹${result.stake.toFixed(0)}`}` : `Total: ${dice[0] + dice[1] + dice[2]}`}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {([
            { id: 'small', label: 'CHHOTA', sub: '3–10 · 2×' },
            { id: 'triple', label: 'TRIPLE', sub: 'Same · 8.5×' },
            { id: 'big', label: 'BADA', sub: '11–18 · 2×' },
          ] as const).map((o) => (
            <button key={o.id} type="button" onClick={() => setPick(o.id)} className={`min-h-[54px] rounded-2xl border-b-[4px] flex flex-col items-center justify-center cursor-pointer ${pick === o.id ? 'bg-pink-500 text-white border-pink-900' : 'bg-white/10 text-white border-black/30'}`}>
              <span className="text-xs font-black">{o.label}</span>
              <span className="text-[10px] font-bold opacity-85">{o.sub}</span>
            </button>
          ))}
        </div>
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={mult}
          disabled={rolling}
          onRecharge={props.onRecharge}
          onAction={handleRoll}
          ctaLabel={`Roll 3 Dice · ${pick.toUpperCase()} · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-pink-400 to-rose-600 text-white border-b-rose-950"
        />
        <ArcadeHistoryBar bets={rolling ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 6) GOLD SCRATCH CARD (Tap 3 foil tiles; 2 same = 1.8x, 3 same = 5-8x)
const SCRATCH_ICONS = ['🍋', '🔔', '⭐', '💎', '👑'];
export function ScratchCardGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.scratch;
  const [amountInput, setAmountInput] = useState('50');
  const [symbols, setSymbols] = useState<string[]>(['👑', '👑', '👑']);
  const [scratched, setScratched] = useState<boolean[]>([false, false, false]);
  const [pending, setPending] = useState<PendingArcadeBet | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'done'>('idle');
  const [lastMsg, setLastMsg] = useState('');
  const gameBets = useSlugBets(props.bets, 'scratch');

  const buyCard = async () => {
    if (status === 'playing') return;
    playRichSound('bet');
    try {
      const p = await debitArcadeStake({
        uid: props.uid,
        slug: 'scratch',
        selectionValue: 'SCRATCH:3T',
        amount: Number(amountInput),
        feePercent: props.serviceFeePercent,
        description: `Scratch Card ₹${amountInput}`,
      });
      setSymbols([
        SCRATCH_ICONS[cryptoRandomInt(5)],
        SCRATCH_ICONS[cryptoRandomInt(5)],
        SCRATCH_ICONS[cryptoRandomInt(5)],
      ]);
      setScratched([false, false, false]);
      setPending(p);
      setLastMsg('');
      setStatus('playing');
    } catch (err) {
      props.onToast('error', 'Buy failed', err instanceof Error ? err.message : undefined);
    }
  };

  const reveal = async (idx: number) => {
    if (status !== 'playing' || scratched[idx] || !pending) return;
    const next = [...scratched];
    next[idx] = true;
    setScratched(next);
    playRichSound('card');

    if (next.every(Boolean)) {
      const [a, b, c] = symbols;
      const mult = a === b && b === c ? (a === '👑' ? 8.0 : 5.0) : a === b || b === c || a === c ? 1.8 : 0;
      const won = mult > 0;
      const payout = won
        ? calculateCappedPayout(pending.bet.totalAmount, pending.bet.deliveryAmount, mult)
        : 0;
      const cur = pending;
      setPending(null);
      setStatus('done');
      setLastMsg(won ? `Match ${mult}×! +₹${payout.toFixed(2)}` : 'No match — Next card!');
      playRichSound(mult >= 5 ? 'jackpot' : won ? 'win' : 'lose');
      await settleArcadeStake({
        pending: cur,
        slug: 'scratch',
        won,
        payout,
        winningNumber: Math.round(mult),
        resultDescription: `${symbols.join(' ')} (${mult}x)`,
      });
      if (won) props.onToast('success', `Scratch Win ${mult}×! +₹${payout.toFixed(2)}`);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="2 Same 1.8× · 3 Same 5× · 3 Crowns 8×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-amber-300/25 p-5 flex-1 min-h-[240px] flex flex-col items-center justify-center gap-4">
        <div className="grid grid-cols-3 gap-3 w-full max-w-[300px]">
          {[0, 1, 2].map((i) => {
            const open = scratched[i] || status === 'done';
            return (
              <button
                key={i}
                type="button"
                disabled={status !== 'playing' || open}
                onClick={() => void reveal(i)}
                className={`h-28 rounded-2xl border-b-[5px] flex items-center justify-center text-4xl font-black transition-all cursor-pointer ${
                  open
                    ? 'bg-slate-950 border-amber-700 ring-2 ring-amber-300/50'
                    : 'bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-500 border-amber-800 text-slate-950 hover:brightness-105'
                }`}
              >
                {open ? symbols[i] : '✨'}
              </button>
            );
          })}
        </div>
        <p className="text-xs font-extrabold text-amber-200 min-h-[20px]">
          {status === 'playing' ? 'Teeno golden box tap karke scratch karo!' : lastMsg || 'Card kharido aur 8× Crown dhoondo'}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={8}
          winLabel="Max (8×)"
          disabled={status === 'playing'}
          onRecharge={props.onRecharge}
          onAction={buyCard}
          ctaLabel={status === 'playing' ? 'Scratch all 3 boxes!' : `Buy Scratch Card · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-yellow-200 to-amber-500 text-slate-950 border-b-amber-900"
        />
        <ArcadeHistoryBar bets={status === 'playing' ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}
