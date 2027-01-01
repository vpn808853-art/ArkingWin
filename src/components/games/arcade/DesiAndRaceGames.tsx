import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Crown,
  Dices,
  Fish,
  Flag,
  Hash,
  Palette,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { FullscreenGameShell } from '../../FullscreenGameShell';
import { ARCADE_GAME_MAP, getArcadeSlugFromBetId } from '../../../services/instantGameCatalog';
import {
  cryptoRandomInt,
  playInstantArcadeRound,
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

// 1) JHANDI MUNDA (3 dice, 6 traditional symbols)
const JM_SYMBOLS = [
  { id: 'crown', label: 'Crown', short: 'CRN', cls: 'from-amber-300 to-yellow-500 text-slate-950' },
  { id: 'flag', label: 'Jhandi', short: 'JHD', cls: 'from-rose-400 to-red-600 text-white' },
  { id: 'heart', label: 'Pan', short: 'PAN', cls: 'from-pink-300 to-rose-500 text-slate-950' },
  { id: 'spade', label: 'Hukum', short: 'HKM', cls: 'from-slate-600 to-slate-900 text-white' },
  { id: 'diamond', label: 'Eent', short: 'ENT', cls: 'from-sky-300 to-blue-600 text-slate-950' },
  { id: 'club', label: 'Chidi', short: 'CHD', cls: 'from-emerald-300 to-teal-600 text-slate-950' },
];

export function JhandiMundaGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.jhandi;
  const [amountInput, setAmountInput] = useState('50');
  const [pick, setPick] = useState<number>(0);
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<number[]>([0, 1, 2]);
  const [outcome, setOutcome] = useState<{ matches: number; mult: number; payout: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'jhandi');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    },
    []
  );

  const handleRoll = async () => {
    if (rolling) return;
    const amt = Number(amountInput);
    const chosen = pick;
    const finalDice = [cryptoRandomInt(6), cryptoRandomInt(6), cryptoRandomInt(6)];
    const matches = finalDice.filter((d) => d === chosen).length;
    const mult = matches === 3 ? 8.0 : matches === 2 ? 3.5 : matches === 1 ? 1.8 : 0;

    setRolling(true);
    setOutcome(null);
    playRichSound('flip');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'jhandi',
        selectionValue: `JM:${JM_SYMBOLS[chosen].short}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Jhandi Munda ${JM_SYMBOLS[chosen].label}`,
        won: mult > 0,
        multiplier: mult,
        winningNumber: matches,
        resultDescription: `${matches} match (${finalDice.map((d) => JM_SYMBOLS[d].short).join('-')})`,
      });

      let count = 0;
      timerRef.current = window.setInterval(() => {
        count++;
        setDice(count < 6 ? [cryptoRandomInt(6), cryptoRandomInt(6), cryptoRandomInt(6)] : finalDice);
        playRichSound('tick');
        if (count >= 6) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          setRolling(false);
          setOutcome({ matches, mult, payout: round.payout });
          playRichSound(matches >= 2 ? 'jackpot' : matches === 1 ? 'win' : 'lose');
          if (mult > 0) {
            props.onToast('success', `${matches} Match (${mult}×)! +₹${round.payout.toFixed(2)}`);
          } else {
            props.onToast('info', 'Koi match nahi — dobara roll karo');
          }
        }
      }, 90);
    } catch (err) {
      setRolling(false);
      props.onToast('error', 'Roll failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="1 match 1.8× · 2 match 3.5× · 3 match 8×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-4 flex-1 min-h-[210px] flex flex-col items-center justify-center gap-4">
        <div className="grid grid-cols-3 gap-3 w-full max-w-[280px]">
          {dice.map((symIdx, idx) => {
            const sym = JM_SYMBOLS[symIdx];
            const isMatch = outcome && symIdx === pick;
            return (
              <div
                key={idx}
                className={`h-24 rounded-2xl bg-gradient-to-br ${sym.cls} border-b-[4px] border-black/45 flex flex-col items-center justify-center gap-1 transition-transform ${
                  isMatch ? 'ring-2 ring-white scale-105' : ''
                } ${rolling ? 'animate-pulse' : ''}`}
              >
                {symIdx === 0 ? <Crown className="w-6 h-6" /> : symIdx === 1 ? <Flag className="w-6 h-6" /> : <Dices className="w-6 h-6" />}
                <span className="text-[11px] font-black">{sym.label}</span>
              </div>
            );
          })}
        </div>

        {outcome && (
          <div
            className={`px-4 py-1.5 rounded-2xl text-xs font-extrabold ${
              outcome.mult > 0
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                : 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
            }`}
          >
            {outcome.mult > 0
              ? `${outcome.matches} Match (${outcome.mult}×) · +₹${outcome.payout.toFixed(2)}`
              : 'No match on 3 dice'}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {JM_SYMBOLS.map((sym, idx) => {
          const active = pick === idx;
          return (
            <button
              key={sym.id}
              type="button"
              disabled={rolling}
              onClick={() => {
                setPick(idx);
                playRichSound('tap');
              }}
              className={`min-h-[44px] rounded-xl text-xs font-extrabold border-b-[3px] transition-all cursor-pointer ${
                active
                  ? `bg-gradient-to-br ${sym.cls} border-white/80 ring-2 ring-white -translate-y-[1px]`
                  : 'bg-white/10 text-slate-100 border-black/35 ring-1 ring-white/12'
              }`}
            >
              {sym.label}
            </button>
          );
        })}
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={8.0}
        winLabel="Triple (8×)"
        disabled={rolling}
        onRecharge={props.onRecharge}
        ctaLabel={rolling ? 'Rolling...' : `Roll for ${JM_SYMBOLS[pick].label} · ₹${amountInput || '0'}`}
        ctaClass="bg-gradient-to-b from-amber-300 via-orange-400 to-orange-600 text-slate-950 border-orange-950"
        ctaIcon={<Dices className="w-4 h-4" />}
        onAction={handleRoll}
      />

      <ArcadeHistoryBar bets={gameBets} emptyText="No rolls yet" />
    </FullscreenGameShell>
  );
}

// 2) LUCKY DIGIT 0-9 (Exact 9x, Odd/Even 2x)
type DigitMode = { type: 'exact'; digit: number } | { type: 'odd' } | { type: 'even' };

export function LuckyDigitGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.matka_pick;
  const [amountInput, setAmountInput] = useState('50');
  const [choice, setChoice] = useState<DigitMode>({ type: 'exact', digit: 7 });
  const [spinning, setSpinning] = useState(false);
  const [shown, setShown] = useState<number>(7);
  const [result, setResult] = useState<{ digit: number; won: boolean; payout: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'matka_pick');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    },
    []
  );

  const mult = choice.type === 'exact' ? 9.0 : 2.0;

  const handlePlay = async () => {
    if (spinning) return;
    const amt = Number(amountInput);
    const drawn = cryptoRandomInt(10);
    const won =
      choice.type === 'exact'
        ? drawn === choice.digit
        : choice.type === 'odd'
          ? drawn % 2 === 1
          : drawn % 2 === 0;
    const sel = choice.type === 'exact' ? `NUM:${choice.digit}` : choice.type.toUpperCase();

    setSpinning(true);
    setResult(null);
    playRichSound('spin');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'matka_pick',
        selectionValue: sel,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Lucky Digit ${sel}`,
        won,
        multiplier: mult,
        winningNumber: drawn,
        resultDescription: `Drawn #${drawn}`,
      });

      let step = 0;
      timerRef.current = window.setInterval(() => {
        step++;
        setShown(step < 8 ? cryptoRandomInt(10) : drawn);
        if (step % 2 === 0) playRichSound('tick');
        if (step >= 8) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          setSpinning(false);
          setResult({ digit: drawn, won, payout: round.payout });
          playRichSound(won ? (choice.type === 'exact' ? 'jackpot' : 'win') : 'lose');
          if (won) {
            props.onToast('success', `Lucky #${drawn}! +₹${round.payout.toFixed(2)}`);
          } else {
            props.onToast('info', `Number aaya #${drawn}`);
          }
        }
      }, 75);
    } catch (err) {
      setSpinning(false);
      props.onToast('error', 'Draw failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Exact digit pe 9× · Odd/Even pe 2×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-5 flex-1 min-h-[190px] flex flex-col items-center justify-center gap-3">
        <div
          className={`w-28 h-28 rounded-full border-4 flex items-center justify-center text-5xl font-black font-mono shadow-lg transition-all ${
            result
              ? result.won
                ? 'bg-emerald-500/25 border-emerald-300 text-emerald-200'
                : 'bg-rose-500/25 border-rose-300 text-rose-200'
              : 'bg-amber-400/20 border-amber-300 text-amber-200'
          }`}
        >
          {shown}
        </div>
        {result && (
          <p className={`text-xs font-extrabold ${result.won ? 'text-emerald-300' : 'text-rose-300'}`}>
            {result.won ? `Hit #${result.digit}! +₹${result.payout.toFixed(2)}` : `Drawn #${result.digit} — Missed`}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(['odd', 'even'] as const).map((t) => {
          const active = choice.type === t;
          return (
            <button
              key={t}
              type="button"
              disabled={spinning}
              onClick={() => {
                setChoice({ type: t });
                playRichSound('tap');
              }}
              className={`min-h-[42px] rounded-xl text-xs font-extrabold border-b-[3px] cursor-pointer ${
                active
                  ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border-amber-800'
                  : 'bg-white/10 text-white border-black/35 ring-1 ring-white/12'
              }`}
            >
              {t === 'odd' ? 'ODD (1,3,5,7,9) · 2×' : 'EVEN (0,2,4,6,8) · 2×'}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
          const active = choice.type === 'exact' && choice.digit === d;
          return (
            <button
              key={d}
              type="button"
              disabled={spinning}
              onClick={() => {
                setChoice({ type: 'exact', digit: d });
                playRichSound('tap');
              }}
              className={`min-h-[42px] rounded-xl font-mono text-sm font-black border-b-[3px] cursor-pointer ${
                active
                  ? 'bg-gradient-to-b from-yellow-200 to-amber-500 text-slate-950 border-amber-900 -translate-y-[1px]'
                  : 'bg-white/10 text-slate-100 border-black/35 ring-1 ring-white/12'
              }`}
            >
              {d}
            </button>
          );
        })}
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={mult}
        disabled={spinning}
        onRecharge={props.onRecharge}
        ctaLabel={
          spinning
            ? 'Drawing...'
            : `Draw ${choice.type === 'exact' ? `#${choice.digit}` : choice.type.toUpperCase()} · ₹${amountInput || '0'}`
        }
        ctaClass="bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 text-slate-950 border-amber-950"
        ctaIcon={<Hash className="w-4 h-4" />}
        onAction={handlePlay}
      />

      <ArcadeHistoryBar bets={gameBets} emptyText="No draws yet" />
    </FullscreenGameShell>
  );
}

// 3) COLOUR BLAST (4 colors: Red 2x, Blue 2x, Green 3x, Gold 5x)
const BLAST_COLORS = [
  { id: 'RED', label: 'Red', mult: 2.0, weight: 40, bg: 'from-rose-400 to-red-600' },
  { id: 'BLUE', label: 'Blue', mult: 2.0, weight: 36, bg: 'from-sky-400 to-blue-600' },
  { id: 'GREEN', label: 'Green', mult: 3.0, weight: 16, bg: 'from-emerald-400 to-teal-600' },
  { id: 'GOLD', label: 'Gold', mult: 5.0, weight: 8, bg: 'from-yellow-200 via-amber-400 to-orange-500 text-slate-950' },
];

export function ColorBlastGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.color_blast;
  const [amountInput, setAmountInput] = useState('50');
  const [pick, setPick] = useState<number>(0);
  const [blasting, setBlasting] = useState(false);
  const [lastIdx, setLastIdx] = useState<number | null>(null);
  const [result, setResult] = useState<{ won: boolean; payout: number; idx: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'color_blast');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  const pickWeightedColor = (): number => {
    let r = cryptoRandomInt(100);
    for (let i = 0; i < BLAST_COLORS.length; i++) {
      if (r < BLAST_COLORS[i].weight) return i;
      r -= BLAST_COLORS[i].weight;
    }
    return 0;
  };

  const handleBlast = async () => {
    if (blasting) return;
    const amt = Number(amountInput);
    const chosen = pick;
    const drawn = pickWeightedColor();
    const won = drawn === chosen;
    const mult = BLAST_COLORS[chosen].mult;

    setBlasting(true);
    setResult(null);
    playRichSound('pop');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'color_blast',
        selectionValue: `CLR:${BLAST_COLORS[chosen].id}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Colour Blast ${BLAST_COLORS[chosen].label}`,
        won,
        multiplier: mult,
        winningNumber: drawn,
        resultDescription: `Blasted ${BLAST_COLORS[drawn].label}`,
      });

      timerRef.current = window.setTimeout(() => {
        setBlasting(false);
        setLastIdx(drawn);
        setResult({ won, payout: round.payout, idx: drawn });
        playRichSound(won ? (mult >= 5 ? 'jackpot' : 'win') : 'lose');
        if (won) {
          props.onToast('success', `${BLAST_COLORS[drawn].label} Blast! +₹${round.payout.toFixed(2)}`);
        } else {
          props.onToast('info', `Blasted ${BLAST_COLORS[drawn].label}`);
        }
      }, 340);
    } catch (err) {
      setBlasting(false);
      props.onToast('error', 'Blast failed', err instanceof Error ? err.message : undefined);
    }
  };

  const activeColor = lastIdx !== null ? BLAST_COLORS[lastIdx] : BLAST_COLORS[pick];

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Rang chuno aur blast karo — Gold pe 5×!"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-5 flex-1 min-h-[220px] flex flex-col items-center justify-center gap-4">
        <div
          className={`w-32 h-32 rounded-full bg-gradient-to-br ${activeColor.bg} shadow-[0_0_40px_rgba(167,139,250,0.45)] flex flex-col items-center justify-center transition-transform ${
            blasting ? 'scale-125 animate-pulse' : 'scale-100'
          }`}
        >
          <Sparkles className="w-7 h-7 mb-1" />
          <span className="text-sm font-black uppercase">{activeColor.label}</span>
          <span className="text-xs font-mono font-bold opacity-90">{activeColor.mult}×</span>
        </div>

        {result && (
          <p className={`text-xs font-extrabold ${result.won ? 'text-emerald-300' : 'text-rose-300'}`}>
            {result.won
              ? `BOOM! ${BLAST_COLORS[result.idx].label} Hit · +₹${result.payout.toFixed(2)}`
              : `Blast came ${BLAST_COLORS[result.idx].label}`}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {BLAST_COLORS.map((c, idx) => {
          const selected = pick === idx;
          return (
            <button
              key={c.id}
              type="button"
              disabled={blasting}
              onClick={() => {
                setPick(idx);
                playRichSound('tap');
              }}
              className={`min-h-[48px] rounded-2xl bg-gradient-to-r ${c.bg} text-xs font-black border-b-[3px] border-black/40 cursor-pointer flex items-center justify-between px-3.5 ${
                selected ? 'ring-2 ring-white scale-[1.02]' : 'opacity-75'
              }`}
            >
              <span>{c.label}</span>
              <span className="font-mono">{c.mult}×</span>
            </button>
          );
        })}
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={BLAST_COLORS[pick].mult}
        disabled={blasting}
        onRecharge={props.onRecharge}
        ctaLabel={blasting ? 'Blasting...' : `Blast ${BLAST_COLORS[pick].label} · ₹${amountInput || '0'}`}
        ctaClass="bg-gradient-to-b from-violet-300 via-fuchsia-400 to-indigo-600 text-slate-950 border-indigo-950"
        ctaIcon={<Palette className="w-4 h-4" />}
        onAction={handleBlast}
      />

      <ArcadeHistoryBar bets={gameBets} emptyText="No blasts yet" />
    </FullscreenGameShell>
  );
}

// 4) MINI HORSE RACE (4 horses, 3.6x win)
const HORSES = [
  { id: 0, name: 'Toofan', num: '#1', cls: 'bg-rose-500 text-white' },
  { id: 1, name: 'Badal', num: '#2', cls: 'bg-sky-500 text-white' },
  { id: 2, name: 'Sher', num: '#3', cls: 'bg-amber-400 text-slate-950' },
  { id: 3, name: 'Raja', num: '#4', cls: 'bg-emerald-500 text-slate-950' },
];

export function HorseRaceGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.horse_race;
  const [amountInput, setAmountInput] = useState('50');
  const [pick, setPick] = useState<number>(0);
  const [racing, setRacing] = useState(false);
  const [progress, setProgress] = useState<number[]>([0, 0, 0, 0]);
  const [winner, setWinner] = useState<{ idx: number; won: boolean; payout: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'horse_race');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    },
    []
  );

  const handleRace = async () => {
    if (racing) return;
    const amt = Number(amountInput);
    const chosen = pick;
    const winIdx = cryptoRandomInt(4);
    const won = winIdx === chosen;

    setRacing(true);
    setWinner(null);
    setProgress([0, 0, 0, 0]);
    playRichSound('bell');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'horse_race',
        selectionValue: `HORSE:${winIdx === chosen ? chosen + 1 : chosen + 1}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Horse Race ${HORSES[chosen].name}`,
        won,
        multiplier: 3.6,
        winningNumber: winIdx,
        resultDescription: `Winner: ${HORSES[winIdx].name}`,
      });

      let frame = 0;
      const total = 10;
      const cur = [0, 0, 0, 0];
      timerRef.current = window.setInterval(() => {
        frame++;
        for (let i = 0; i < 4; i++) {
          const boost = i === winIdx ? 11.2 : 8.2;
          cur[i] = Math.min(i === winIdx && frame >= total ? 100 : 92, cur[i] + boost + cryptoRandomInt(4) - 1);
        }
        setProgress([...cur]);
        if (frame % 3 === 0) playRichSound('tick');

        if (frame >= total) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          setRacing(false);
          setWinner({ idx: winIdx, won, payout: round.payout });
          playRichSound(won ? 'jackpot' : 'lose');
          if (won) {
            props.onToast('success', `${HORSES[winIdx].name} Jeeta! +₹${round.payout.toFixed(2)}`);
          } else {
            props.onToast('info', `${HORSES[winIdx].name} jeet gaya`);
          }
        }
      }, 120);
    } catch (err) {
      setRacing(false);
      props.onToast('error', 'Race failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="4 ghode ki race · Winner pe 3.6×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/35 ring-1 ring-white/12 p-4 flex-1 min-h-[240px] flex flex-col justify-center gap-3">
        {HORSES.map((h, idx) => (
          <div key={h.id} className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-slate-100">
                {h.num} {h.name} {pick === idx ? '· Your Pick' : ''}
              </span>
              {winner?.idx === idx && (
                <span className="text-amber-300 flex items-center gap-1 font-extrabold">
                  <Trophy className="w-3 h-3" /> WIN
                </span>
              )}
            </div>
            <div className="relative h-7 rounded-xl bg-emerald-950/80 ring-1 ring-white/10 overflow-hidden px-1 flex items-center">
              <div className="absolute right-2 top-0 bottom-0 w-1 bg-white/35" />
              <div
                className={`h-5 px-2 rounded-lg text-[10px] font-black flex items-center justify-center transition-all duration-150 ${h.cls}`}
                style={{ marginLeft: `${Math.min(78, progress[idx] * 0.78)}%` }}
              >
                {h.num}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {HORSES.map((h, idx) => (
          <button
            key={h.id}
            type="button"
            disabled={racing}
            onClick={() => {
              setPick(idx);
              playRichSound('tap');
            }}
            className={`min-h-[44px] rounded-xl text-[11px] font-extrabold border-b-[3px] cursor-pointer ${
              pick === idx
                ? `${h.cls} border-white/80 ring-2 ring-white`
                : 'bg-white/10 text-slate-100 border-black/35 ring-1 ring-white/12'
            }`}
          >
            {h.name}
          </button>
        ))}
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={3.6}
        disabled={racing}
        onRecharge={props.onRecharge}
        ctaLabel={racing ? 'Racing...' : `Back ${HORSES[pick].name} · ₹${amountInput || '0'}`}
        ctaClass="bg-gradient-to-b from-amber-300 via-lime-400 to-emerald-500 text-slate-950 border-emerald-950"
        ctaIcon={<Flag className="w-4 h-4" />}
        onAction={handleRace}
      />

      <ArcadeHistoryBar bets={gameBets} emptyText="No races yet" />
    </FullscreenGameShell>
  );
}

// 5) GOLDEN FISHING
const FISH_CATCHES = [
  { label: 'Old Boot', mult: 0, weight: 46, cls: 'text-slate-300 bg-slate-700/60' },
  { label: 'Small Fish', mult: 1.5, weight: 28, cls: 'text-cyan-200 bg-cyan-500/25' },
  { label: 'Gold Koi', mult: 3.0, weight: 15, cls: 'text-amber-200 bg-amber-500/25' },
  { label: 'Shark', mult: 5.5, weight: 8, cls: 'text-sky-200 bg-sky-500/25' },
  { label: 'Golden Whale', mult: 8.5, weight: 3, cls: 'text-yellow-200 bg-yellow-500/30' },
];

export function GoldenFishingGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.fish_catch;
  const [amountInput, setAmountInput] = useState('50');
  const [casting, setCasting] = useState(false);
  const [catchInfo, setCatchInfo] = useState<{ idx: number; payout: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'fish_catch');

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  const pickCatch = (): number => {
    let r = cryptoRandomInt(100);
    for (let i = 0; i < FISH_CATCHES.length; i++) {
      if (r < FISH_CATCHES[i].weight) return i;
      r -= FISH_CATCHES[i].weight;
    }
    return 0;
  };

  const handleCast = async () => {
    if (casting) return;
    const amt = Number(amountInput);
    const idx = pickCatch();
    const caught = FISH_CATCHES[idx];

    setCasting(true);
    setCatchInfo(null);
    playRichSound('splash');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'fish_catch',
        selectionValue: 'CAST:LINE',
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Fishing Cast ₹${amt}`,
        won: caught.mult > 0,
        multiplier: caught.mult,
        winningNumber: idx,
        resultDescription: `Caught ${caught.label}`,
      });

      timerRef.current = window.setTimeout(() => {
        setCasting(false);
        setCatchInfo({ idx, payout: round.payout });
        playRichSound(caught.mult >= 5 ? 'jackpot' : caught.mult > 0 ? 'win' : 'lose');
        if (caught.mult > 0) {
          props.onToast('success', `${caught.label} (${caught.mult}×)! +₹${round.payout.toFixed(2)}`);
        } else {
          props.onToast('info', 'Khaali jaal — phir se cast karo!');
        }
      }, 420);
    } catch (err) {
      setCasting(false);
      props.onToast('error', 'Cast failed', err instanceof Error ? err.message : undefined);
    }
  };

  const currentCatch = catchInfo ? FISH_CATCHES[catchInfo.idx] : null;

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Line daalo aur Golden Whale 8.5× pakdo!"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-gradient-to-b from-sky-900/40 via-cyan-950/60 to-blue-950/90 ring-1 ring-cyan-300/20 p-5 flex-1 min-h-[240px] flex flex-col items-center justify-center gap-4">
        <div className="w-28 h-28 rounded-full bg-cyan-400/15 ring-2 ring-cyan-300/35 flex items-center justify-center">
          {casting ? (
            <Anchor className="w-12 h-12 text-cyan-200 animate-bounce" />
          ) : (
            <Fish className="w-14 h-14 text-amber-300" />
          )}
        </div>

        {currentCatch && catchInfo ? (
          <div className={`px-4 py-2 rounded-2xl text-xs font-extrabold ring-1 ring-white/20 ${currentCatch.cls}`}>
            {currentCatch.label} ·{' '}
            {currentCatch.mult > 0
              ? `${currentCatch.mult}× (+₹${catchInfo.payout.toFixed(2)})`
              : 'No Prize'}
          </div>
        ) : (
          <p className="text-xs font-bold text-cyan-100/80">
            {casting ? 'Jaal paani mein hai...' : 'Fish 1.5× · Koi 3× · Shark 5.5× · Whale 8.5×'}
          </p>
        )}

        <div className="flex flex-wrap justify-center gap-1.5">
          {FISH_CATCHES.slice(1).map((f) => (
            <span key={f.label} className="px-2 py-1 rounded-lg bg-white/8 text-[10px] font-bold text-cyan-100">
              {f.label}: {f.mult}×
            </span>
          ))}
        </div>
      </div>

      <ArcadeStakePanel
        amountInput={amountInput}
        onAmountChange={setAmountInput}
        balance={props.balance}
        serviceFeePercent={props.serviceFeePercent}
        multiplier={8.5}
        winLabel="Whale (8.5×)"
        disabled={casting}
        onRecharge={props.onRecharge}
        ctaLabel={casting ? 'Reeling...' : `Cast Fishing Line · ₹${amountInput || '0'}`}
        ctaClass="bg-gradient-to-b from-cyan-200 via-sky-400 to-blue-600 text-slate-950 border-blue-950"
        ctaIcon={<Anchor className="w-4 h-4" />}
        onAction={handleCast}
      />

      <ArcadeHistoryBar bets={gameBets} emptyText="No catches yet" />
    </FullscreenGameShell>
  );
}
