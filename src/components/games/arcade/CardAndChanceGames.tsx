import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CircleDot,
  Flame,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { BetOrder, ToastKind } from '../../../types/game';
import { FullscreenGameShell } from '../../FullscreenGameShell';
import { ARCADE_GAME_MAP, getArcadeSlugFromBetId } from '../../../services/instantGameCatalog';
import {
  cryptoRandomInt,
  playGameTone,
  playInstantArcadeRound,
} from '../../../services/instantGameService';
import { ArcadeHistoryBar, ArcadeStakePanel } from '../InstantGameControls';
import { DrawnCard, drawRandomCard, PlayingCard, rankLabel } from './PlayingCard';

export interface ArcadeGameProps {
  uid: string | null;
  balance: number;
  serviceFeePercent: number;
  bets: BetOrder[];
  onClose: () => void;
  onRecharge: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

function useGameBets(bets: BetOrder[], slug: string, hideWhileBusy: boolean) {
  const preIdsRef = useRef<Set<string> | null>(null);
  const all = useMemo(
    () => bets.filter((b) => getArcadeSlugFromBetId(b.betId) === slug),
    [bets, slug]
  );
  const visible = useMemo(
    () =>
      hideWhileBusy && preIdsRef.current
        ? all.filter((b) => preIdsRef.current?.has(b.betId))
        : all,
    [all, hideWhileBusy]
  );
  return { all, visible, preIdsRef };
}

function ResultBanner({
  won,
  text,
  amountText,
}: {
  won: boolean;
  text: string;
  amountText: string;
}) {
  return (
    <div
      className={`w-full rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm font-extrabold ring-1 ${
        won
          ? 'bg-emerald-500/25 ring-emerald-400/50 text-emerald-100'
          : 'bg-rose-500/20 ring-rose-400/45 text-rose-100'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {won ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
        ) : (
          <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
        )}
        <span className="truncate">{text}</span>
      </div>
      <span className="font-mono tabular-nums shrink-0">{amountText}</span>
    </div>
  );
}

// =========================================================================
// 1) FORTUNE SPIN WHEEL (8 segments: 0x, 1.5x, 0x, 2x, 0x, 3x, 1.5x, 5x)
// =========================================================================
const WHEEL_SEGMENTS = [
  { mult: 0, label: '0×', fill: '#334155', text: '#cbd5e1' },
  { mult: 1.5, label: '1.5×', fill: '#059669', text: '#ffffff' },
  { mult: 0, label: '0×', fill: '#475569', text: '#cbd5e1' },
  { mult: 2.0, label: '2×', fill: '#2563EB', text: '#ffffff' },
  { mult: 0, label: '0×', fill: '#334155', text: '#cbd5e1' },
  { mult: 3.0, label: '3×', fill: '#9333EA', text: '#ffffff' },
  { mult: 1.5, label: '1.5×', fill: '#0D9488', text: '#ffffff' },
  { mult: 5.0, label: '5×', fill: '#F59E0B', text: '#0F172A' },
];

export function SpinWheelGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.wheel;
  const [amountInput, setAmountInput] = useState('50');
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ mult: number; won: boolean; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const { all, visible, preIdsRef } = useGameBets(props.bets, 'wheel', spinning);

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const handleSpin = async () => {
    if (spinning) return;
    const amt = Number(amountInput);
    const idx = cryptoRandomInt(WHEEL_SEGMENTS.length);
    const seg = WHEEL_SEGMENTS[idx];
    const won = seg.mult > 0;
    preIdsRef.current = new Set(all.map((b) => b.betId));
    setSpinning(true);
    setResult(null);
    playGameTone('tap');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'wheel',
        selectionValue: `SPIN:${seg.label}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Spin ₹${amt}`,
        won,
        multiplier: seg.mult,
        winningNumber: idx,
        resultDescription: won ? `Hit ${seg.label} +₹${(amt * seg.mult).toFixed(0)}` : 'Hit 0x',
      });

      const segAngle = 360 / WHEEL_SEGMENTS.length;
      const targetCenter = idx * segAngle + segAngle / 2;
      setRotation((prev) => {
        const curMod = ((prev % 360) + 360) % 360;
        const targetMod = (360 - targetCenter) % 360;
        const delta = (targetMod - curMod + 360) % 360;
        return prev + 360 * 5 + delta;
      });

      timerRef.current = window.setTimeout(() => {
        preIdsRef.current = null;
        setSpinning(false);
        setResult({ mult: seg.mult, won, payout: round.payout, stake: amt });
        playGameTone(won ? 'win' : 'lose');
        if (won) {
          props.onToast('success', `🎡 ${seg.label} Win! +₹${round.payout.toFixed(2)}`);
        } else {
          props.onToast('info', '0× aaya — agli baar try karein!');
        }
      }, 2100);
    } catch (err) {
      preIdsRef.current = null;
      setSpinning(false);
      props.onToast('error', 'Spin failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Win up to 5.0× instantly"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="relative overflow-hidden rounded-3xl bg-black/30 ring-1 ring-white/12 p-4 flex-1 min-h-[260px] flex flex-col items-center justify-center">
        {/* Pointer */}
        <div className="relative z-20 -mb-3 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-amber-300 drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]" />

        <div className="relative w-56 h-56 sm:w-64 sm:h-64">
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full drop-shadow-[0_14px_26px_rgba(0,0,0,0.6)] transition-transform duration-[2000ms] ease-[cubic-bezier(0.14,0.88,0.2,1)]"
            style={{ transform: `rotate(${rotation}deg)` }}
          >
            <circle cx="100" cy="100" r="98" fill="#F59E0B" />
            <circle cx="100" cy="100" r="92" fill="#0F172A" />
            {WHEEL_SEGMENTS.map((seg, i) => {
              const step = 45;
              const startRad = ((i * step - 90) * Math.PI) / 180;
              const endRad = (((i + 1) * step - 90) * Math.PI) / 180;
              const x1 = 100 + 90 * Math.cos(startRad);
              const y1 = 100 + 90 * Math.sin(startRad);
              const x2 = 100 + 90 * Math.cos(endRad);
              const y2 = 100 + 90 * Math.sin(endRad);
              const midDeg = i * step + step / 2;
              return (
                <g key={i}>
                  <path
                    d={`M100,100 L${x1},${y1} A90,90 0 0,1 ${x2},${y2} Z`}
                    fill={seg.fill}
                    stroke="#0F172A"
                    strokeWidth="2"
                  />
                  <text
                    x="100"
                    y="40"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={seg.text}
                    fontSize="13"
                    fontWeight="900"
                    transform={`rotate(${midDeg} 100 100)`}
                  >
                    {seg.label}
                  </text>
                </g>
              );
            })}
            <circle cx="100" cy="100" r="18" fill="#FBBF24" stroke="#78350F" strokeWidth="3" />
            <circle cx="100" cy="100" r="7" fill="#0F172A" />
          </svg>
        </div>

        <div className="mt-4 w-full min-h-[42px] flex items-center justify-center">
          {spinning ? (
            <p className="text-xs font-extrabold text-fuchsia-200 animate-pulse">Chakri ghoom rahi hai...</p>
          ) : result ? (
            <ResultBanner
              won={result.won}
              text={result.won ? `Hit ${result.mult}× Jackpot!` : 'Landed on 0× — Try again'}
              amountText={result.won ? `+₹${result.payout.toFixed(2)}` : `-₹${result.stake.toFixed(0)}`}
            />
          ) : (
            <p className="text-xs text-slate-300 font-semibold">Max payout 5.0× · Har spin turant result</p>
          )}
        </div>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={5}
          winLabel="Max Win (5×)"
          disabled={spinning}
          onRecharge={props.onRecharge}
          onAction={handleSpin}
          ctaIcon={<RefreshCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />}
          ctaLabel={spinning ? 'Spinning...' : `Spin Wheel · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-fuchsia-400 to-purple-600 text-white border-b-purple-950"
        />
        <ArcadeHistoryBar
          bets={visible}
          formatPick={(v) => v.replace('SPIN:', 'Hit ')}
          recentChips={visible.slice(0, 10).map((b) => (
            <span
              key={b.betId}
              className={`px-2 py-0.5 rounded-full text-[10px] font-black font-mono shrink-0 ${
                b.status === 'won' ? 'bg-amber-400 text-slate-950' : 'bg-white/12 text-slate-300'
              }`}
            >
              {b.selectionValue.replace('SPIN:', '')}
            </span>
          ))}
        />
      </div>
    </FullscreenGameShell>
  );
}

// =========================================================================
// 2) DRAGON VS TIGER (2x Dragon / 2x Tiger / 8x Tie)
// =========================================================================
type DtChoice = 'dragon' | 'tiger' | 'tie';

export function DragonTigerGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.dragon;
  const [choice, setChoice] = useState<DtChoice>('dragon');
  const [amountInput, setAmountInput] = useState('50');
  const [dealing, setDealing] = useState(false);
  const [cards, setCards] = useState<{ dragon: DrawnCard | null; tiger: DrawnCard | null }>({
    dragon: null,
    tiger: null,
  });
  const [result, setResult] = useState<{ winner: DtChoice; won: boolean; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const { all, visible, preIdsRef } = useGameBets(props.bets, 'dragon', dealing);

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const mult = choice === 'tie' ? 8.0 : 2.0;

  const handleDeal = async () => {
    if (dealing) return;
    const amt = Number(amountInput);
    const dragonCard = drawRandomCard();
    const tigerCard = drawRandomCard();
    const winner: DtChoice =
      dragonCard.rank > tigerCard.rank ? 'dragon' : tigerCard.rank > dragonCard.rank ? 'tiger' : 'tie';
    const won = winner === choice;

    preIdsRef.current = new Set(all.map((b) => b.betId));
    setDealing(true);
    setResult(null);
    setCards({ dragon: null, tiger: null });
    playGameTone('tap');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'dragon',
        selectionValue: `${choice.toUpperCase()}:${winner[0].toUpperCase()}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `${choice.toUpperCase()} ₹${amt}`,
        won,
        multiplier: mult,
        winningNumber: winner === 'dragon' ? 1 : winner === 'tiger' ? 2 : 0,
        resultDescription: `${winner.toUpperCase()} (${rankLabel(dragonCard.rank)} vs ${rankLabel(tigerCard.rank)})`,
      });

      timerRef.current = window.setTimeout(() => {
        preIdsRef.current = null;
        setCards({ dragon: dragonCard, tiger: tigerCard });
        setDealing(false);
        setResult({ winner, won, payout: round.payout, stake: amt });
        playGameTone(won ? 'win' : 'lose');
        if (won) {
          props.onToast('success', `${winner.toUpperCase()} Won! +₹${round.payout.toFixed(2)}`);
        } else {
          props.onToast('info', `${winner.toUpperCase()} jita (${rankLabel(dragonCard.rank)} vs ${rankLabel(tigerCard.rank)})`);
        }
      }, 900);
    } catch (err) {
      preIdsRef.current = null;
      setDealing(false);
      props.onToast('error', 'Deal failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Dragon 2× · Tie 8× · Tiger 2×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="relative overflow-hidden rounded-3xl bg-black/32 ring-1 ring-white/12 p-5 flex-1 min-h-[240px] flex flex-col items-center justify-center gap-4">
        <div className="flex items-center justify-center gap-5 sm:gap-8">
          <PlayingCard
            card={cards.dragon}
            hidden={dealing || !cards.dragon}
            label="DRAGON"
            highlight={result?.winner === 'dragon' ? 'win' : result?.winner === 'tie' ? 'gold' : 'none'}
          />
          <span className="text-lg font-black text-amber-300">VS</span>
          <PlayingCard
            card={cards.tiger}
            hidden={dealing || !cards.tiger}
            label="TIGER"
            highlight={result?.winner === 'tiger' ? 'win' : result?.winner === 'tie' ? 'gold' : 'none'}
          />
        </div>

        <div className="w-full min-h-[42px] flex items-center justify-center">
          {dealing ? (
            <p className="text-xs font-extrabold text-amber-200 animate-pulse">Cards khul rahe hain...</p>
          ) : result ? (
            <ResultBanner
              won={result.won}
              text={`${result.winner.toUpperCase()} Won! (${rankLabel(cards.dragon?.rank || 1)} vs ${rankLabel(cards.tiger?.rank || 1)})`}
              amountText={result.won ? `+₹${result.payout.toFixed(2)}` : `-₹${result.stake.toFixed(0)}`}
            />
          ) : (
            <p className="text-xs text-slate-300 font-semibold">Dragon, Tie, ya Tiger chuno (K sabse bada)</p>
          )}
        </div>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'dragon' as DtChoice, label: 'DRAGON', sub: '2.0×', active: 'bg-gradient-to-b from-rose-400 to-red-600 text-white border-b-red-950' },
              { id: 'tie' as DtChoice, label: 'TIE', sub: '8.0×', active: 'bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 border-b-amber-800' },
              { id: 'tiger' as DtChoice, label: 'TIGER', sub: '2.0×', active: 'bg-gradient-to-b from-sky-400 to-blue-600 text-white border-b-blue-950' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={dealing}
              onClick={() => setChoice(opt.id)}
              className={`min-h-[58px] rounded-2xl border-b-[4px] flex flex-col items-center justify-center transition-all cursor-pointer active:translate-y-[2px] active:border-b-[1px] ${
                choice === opt.id
                  ? opt.active
                  : 'bg-white/10 text-slate-100 border-b-black/40 ring-1 ring-white/10'
              }`}
            >
              <span className="text-xs font-black">{opt.label}</span>
              <span className="text-[10px] font-bold opacity-85">{opt.sub}</span>
            </button>
          ))}
        </div>

        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={mult}
          disabled={dealing}
          onRecharge={props.onRecharge}
          onAction={handleDeal}
          ctaIcon={<Flame className="w-4 h-4" />}
          ctaLabel={dealing ? 'Dealing...' : `Deal · ${choice.toUpperCase()} · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 border-b-amber-800"
        />

        <ArcadeHistoryBar
          bets={visible}
          formatPick={(v) => v.split(':')[0]}
          recentChips={visible.slice(0, 12).map((b) => {
            const w = b.selectionValue.split(':')[1] || 'D';
            return (
              <span
                key={b.betId}
                className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-black ${
                  w === 'D'
                    ? 'bg-rose-500 text-white'
                    : w === 'T'
                      ? 'bg-sky-500 text-white'
                      : 'bg-amber-400 text-slate-950'
                }`}
              >
                {w === 'D' ? 'D' : w === 'T' ? 'T' : '='}
              </span>
            );
          })}
        />
      </div>
    </FullscreenGameShell>
  );
}

// =========================================================================
// 3) ANDAR BAHAR (2x)
// =========================================================================
type AbSide = 'andar' | 'bahar';

export function AndarBaharGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.andar;
  const [pick, setPick] = useState<AbSide>('andar');
  const [amountInput, setAmountInput] = useState('50');
  const [playing, setPlaying] = useState(false);
  const [joker, setJoker] = useState<DrawnCard>(() => drawRandomCard());
  const [andarCard, setAndarCard] = useState<DrawnCard | null>(null);
  const [baharCard, setBaharCard] = useState<DrawnCard | null>(null);
  const [matchedSide, setMatchedSide] = useState<AbSide | null>(null);
  const [result, setResult] = useState<{ won: boolean; side: AbSide; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const { all, visible, preIdsRef } = useGameBets(props.bets, 'andar', playing);

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const handlePlay = async () => {
    if (playing) return;
    const amt = Number(amountInput);
    const activeJoker = drawRandomCard();
    const winSide: AbSide = cryptoRandomInt(2) === 0 ? 'andar' : 'bahar';
    const won = winSide === pick;
    const nonMatch = (): DrawnCard => {
      let c = drawRandomCard();
      while (c.rank === activeJoker.rank) c = drawRandomCard();
      return c;
    };
    const matchCard: DrawnCard = {
      rank: activeJoker.rank,
      suit: (['♠', '♥', '♦', '♣'] as const)[cryptoRandomInt(4)],
    };
    const finalAndar = winSide === 'andar' ? matchCard : nonMatch();
    const finalBahar = winSide === 'bahar' ? matchCard : nonMatch();

    preIdsRef.current = new Set(all.map((b) => b.betId));
    setPlaying(true);
    setJoker(activeJoker);
    setAndarCard(null);
    setBaharCard(null);
    setMatchedSide(null);
    setResult(null);
    playGameTone('tap');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'andar',
        selectionValue: `${pick.toUpperCase()}:${winSide[0].toUpperCase()}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `${pick.toUpperCase()} ₹${amt}`,
        won,
        multiplier: 2.0,
        winningNumber: winSide === 'andar' ? 1 : 2,
        resultDescription: `Joker ${rankLabel(activeJoker.rank)} matched ${winSide.toUpperCase()}`,
      });

      timerRef.current = window.setTimeout(() => {
        preIdsRef.current = null;
        setAndarCard(finalAndar);
        setBaharCard(finalBahar);
        setMatchedSide(winSide);
        setPlaying(false);
        setResult({ won, side: winSide, payout: round.payout, stake: amt });
        playGameTone(won ? 'win' : 'lose');
        if (won) props.onToast('success', `${winSide.toUpperCase()} Match! +₹${round.payout.toFixed(2)}`);
        else props.onToast('info', `Match ${winSide.toUpperCase()} par hua`);
      }, 1000);
    } catch (err) {
      preIdsRef.current = null;
      setPlaying(false);
      props.onToast('error', 'Round failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Joker match kahan hoga? · 2.0×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/30 ring-1 ring-white/12 p-4 flex-1 min-h-[250px] flex flex-col items-center justify-center gap-4">
        <PlayingCard card={joker} label="JOKER" size="sm" highlight="gold" />
        <div className="flex items-center justify-center gap-6">
          <PlayingCard
            card={andarCard}
            hidden={playing || !andarCard}
            label="ANDAR"
            size="md"
            highlight={matchedSide === 'andar' ? 'win' : 'none'}
          />
          <PlayingCard
            card={baharCard}
            hidden={playing || !baharCard}
            label="BAHAR"
            size="md"
            highlight={matchedSide === 'bahar' ? 'win' : 'none'}
          />
        </div>
        <div className="w-full min-h-[42px] flex items-center justify-center">
          {playing ? (
            <p className="text-xs font-extrabold text-emerald-200 animate-pulse">Cards distribute ho rahe hain...</p>
          ) : result ? (
            <ResultBanner
              won={result.won}
              text={`Joker ${rankLabel(joker.rank)} landed on ${result.side.toUpperCase()}`}
              amountText={result.won ? `+₹${result.payout.toFixed(2)}` : `-₹${result.stake.toFixed(0)}`}
            />
          ) : (
            <p className="text-xs text-slate-300 font-semibold">Andar ya Bahar chuno · Instant 2× Payout</p>
          )}
        </div>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          {(['andar', 'bahar'] as const).map((side) => (
            <button
              key={side}
              type="button"
              disabled={playing}
              onClick={() => setPick(side)}
              className={`min-h-[54px] rounded-2xl border-b-[4px] font-black text-sm uppercase cursor-pointer transition-all active:translate-y-[2px] active:border-b-[1px] ${
                pick === side
                  ? side === 'andar'
                    ? 'bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 border-b-teal-900'
                    : 'bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 border-b-amber-800'
                  : 'bg-white/10 text-white border-b-black/40 ring-1 ring-white/10'
              }`}
            >
              {side} · 2×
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
          ctaLabel={playing ? 'Dealing...' : `Play · ${pick.toUpperCase()} · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 border-b-teal-900"
        />

        <ArcadeHistoryBar
          bets={visible}
          formatPick={(v) => v.split(':')[0]}
          recentChips={visible.slice(0, 12).map((b) => {
            const s = b.selectionValue.split(':')[1] || 'A';
            return (
              <span
                key={b.betId}
                className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-black ${
                  s === 'A' ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'
                }`}
              >
                {s}
              </span>
            );
          })}
        />
      </div>
    </FullscreenGameShell>
  );
}

// =========================================================================
// 4) HIGH / LOW CARD (2.0x)
// =========================================================================
type HlChoice = 'low' | 'high';

export function HighLowGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.hilo;
  const [currentCard, setCurrentCard] = useState<DrawnCard>({ rank: 7, suit: '♠' });
  const [nextCard, setNextCard] = useState<DrawnCard | null>(null);
  const [pick, setPick] = useState<HlChoice>('high');
  const [amountInput, setAmountInput] = useState('50');
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState<{ won: boolean; dir: HlChoice; payout: number; stake: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const { all, visible, preIdsRef } = useGameBets(props.bets, 'hilo', playing);

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const handlePlay = async () => {
    if (playing) return;
    const amt = Number(amountInput);
    const base = currentCard.rank === 1 || currentCard.rank === 13 ? { ...currentCard, rank: 7 } : currentCard;
    let drawn = drawRandomCard();
    while (drawn.rank === base.rank) drawn = drawRandomCard();
    const dir: HlChoice = drawn.rank > base.rank ? 'high' : 'low';
    const won = dir === pick;

    preIdsRef.current = new Set(all.map((b) => b.betId));
    setPlaying(true);
    setCurrentCard(base);
    setNextCard(null);
    setResult(null);
    playGameTone('tap');

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'hilo',
        selectionValue: `${pick.toUpperCase()}:${dir === 'high' ? 'H' : 'L'}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `${pick.toUpperCase()} vs ${rankLabel(base.rank)}`,
        won,
        multiplier: 2.0,
        winningNumber: drawn.rank % 10,
        resultDescription: `${rankLabel(base.rank)} -> ${rankLabel(drawn.rank)} (${dir.toUpperCase()})`,
      });

      timerRef.current = window.setTimeout(() => {
        preIdsRef.current = null;
        setNextCard(drawn);
        setPlaying(false);
        setResult({ won, dir, payout: round.payout, stake: amt });
        playGameTone(won ? 'win' : 'lose');
        if (won) props.onToast('success', `${rankLabel(drawn.rank)} (${dir.toUpperCase()}) Won! +₹${round.payout.toFixed(2)}`);
        else props.onToast('info', `Agla card ${rankLabel(drawn.rank)} (${dir.toUpperCase()}) aaya`);
        // Rotate next card after brief delay? Keep both visible; next round uses fresh card if A/K.
        if (drawn.rank >= 2 && drawn.rank <= 12) {
          setCurrentCard(drawn);
        }
      }, 850);
    } catch (err) {
      preIdsRef.current = null;
      setPlaying(false);
      props.onToast('error', 'Round failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Agla card CHHOTA ya BADA? · 2.0×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/30 ring-1 ring-white/12 p-5 flex-1 min-h-[240px] flex flex-col items-center justify-center gap-4">
        <div className="flex items-center justify-center gap-6">
          <PlayingCard card={currentCard} label="CURRENT" highlight="gold" />
          <PlayingCard
            card={nextCard}
            hidden={playing || !nextCard}
            label="NEXT CARD"
            highlight={result ? (result.won ? 'win' : 'lose') : 'none'}
          />
        </div>
        <div className="w-full min-h-[42px] flex items-center justify-center">
          {playing ? (
            <p className="text-xs font-extrabold text-sky-200 animate-pulse">Next card draw ho raha hai...</p>
          ) : result ? (
            <ResultBanner
              won={result.won}
              text={result.won ? `Correct! Next was ${result.dir.toUpperCase()}` : `Next card was ${result.dir.toUpperCase()}`}
              amountText={result.won ? `+₹${result.payout.toFixed(2)}` : `-₹${result.stake.toFixed(0)}`}
            />
          ) : (
            <p className="text-xs text-slate-300 font-semibold">Current card: {rankLabel(currentCard.rank)} · Agla Higher ya Lower?</p>
          )}
        </div>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={playing}
            onClick={() => setPick('low')}
            className={`min-h-[54px] rounded-2xl border-b-[4px] flex items-center justify-center gap-2 font-black text-sm cursor-pointer active:translate-y-[2px] active:border-b-[1px] ${
              pick === 'low'
                ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white border-b-rose-900'
                : 'bg-white/10 text-rose-100 border-b-black/40 ring-1 ring-white/10'
            }`}
          >
            <TrendingDown className="w-4 h-4" />
            <span>LOWER · 2×</span>
          </button>
          <button
            type="button"
            disabled={playing}
            onClick={() => setPick('high')}
            className={`min-h-[54px] rounded-2xl border-b-[4px] flex items-center justify-center gap-2 font-black text-sm cursor-pointer active:translate-y-[2px] active:border-b-[1px] ${
              pick === 'high'
                ? 'bg-gradient-to-b from-cyan-300 to-teal-500 text-slate-950 border-b-teal-900'
                : 'bg-white/10 text-cyan-100 border-b-black/40 ring-1 ring-white/10'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>HIGHER · 2×</span>
          </button>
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
          ctaLabel={playing ? 'Drawing...' : `Draw Card · ${pick.toUpperCase()} · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-sky-300 to-cyan-500 text-slate-950 border-b-cyan-900"
        />

        <ArcadeHistoryBar
          bets={visible}
          formatPick={(v) => v.split(':')[0]}
          recentChips={visible.slice(0, 12).map((b) => {
            const d = b.selectionValue.split(':')[1] || 'H';
            return (
              <span
                key={b.betId}
                className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-black ${
                  d === 'H' ? 'bg-cyan-400 text-slate-950' : 'bg-rose-500 text-white'
                }`}
              >
                {d === 'H' ? '↑' : '↓'}
              </span>
            );
          })}
        />
      </div>
    </FullscreenGameShell>
  );
}

// =========================================================================
// 5) MINI ROULETTE (Red 2x / Black 2x / Gold 0 = 8x)
// =========================================================================
type RltChoice = 'red' | 'black' | 'gold';
const ROULETTE_SLOTS = Array.from({ length: 12 }, (_, n) => ({
  num: n,
  color: n === 0 ? ('gold' as RltChoice) : n % 2 === 1 ? ('red' as RltChoice) : ('black' as RltChoice),
}));

export function RouletteMiniGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.roulette;
  const [pick, setPick] = useState<RltChoice>('red');
  const [amountInput, setAmountInput] = useState('50');
  const [spinning, setSpinning] = useState(false);
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [result, setResult] = useState<{ slot: number; color: RltChoice; won: boolean; payout: number; stake: number } | null>(null);
  const intervalRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const { all, visible, preIdsRef } = useGameBets(props.bets, 'roulette', spinning);

  useEffect(() => () => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  const mult = pick === 'gold' ? 8.0 : 2.0;

  const handleSpin = async () => {
    if (spinning) return;
    const amt = Number(amountInput);
    const landIdx = cryptoRandomInt(12);
    const landed = ROULETTE_SLOTS[landIdx];
    const won = landed.color === pick;

    preIdsRef.current = new Set(all.map((b) => b.betId));
    setSpinning(true);
    setResult(null);
    playGameTone('tap');

    intervalRef.current = window.setInterval(() => {
      setActiveSlot((s) => (s + 1) % 12);
    }, 90);

    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'roulette',
        selectionValue: `${pick.toUpperCase()}:${landed.num}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `${pick.toUpperCase()} ₹${amt}`,
        won,
        multiplier: mult,
        winningNumber: landed.num % 10,
        resultDescription: `Landed ${landed.num} (${landed.color.toUpperCase()})`,
      });

      timerRef.current = window.setTimeout(() => {
        if (intervalRef.current) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        preIdsRef.current = null;
        setActiveSlot(landed.num);
        setSpinning(false);
        setResult({ slot: landed.num, color: landed.color, won, payout: round.payout, stake: amt });
        playGameTone(won ? 'win' : 'lose');
        if (won) props.onToast('success', `Landed ${landed.num} (${landed.color.toUpperCase()})! +₹${round.payout.toFixed(2)}`);
        else props.onToast('info', `Landed ${landed.num} (${landed.color.toUpperCase()})`);
      }, 1500);
    } catch (err) {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      preIdsRef.current = null;
      setSpinning(false);
      props.onToast('error', 'Spin failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell
      title={meta.title}
      subtitle="Red 2× · Gold 0 = 8× · Black 2×"
      themeClass={meta.themeClass}
      balance={props.balance}
      onClose={props.onClose}
      onRecharge={props.onRecharge}
    >
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-4 flex-1 min-h-[240px] flex flex-col items-center justify-center gap-4">
        <div className="grid grid-cols-4 gap-2 w-full max-w-[290px]">
          {ROULETTE_SLOTS.map((slot) => {
            const isLit = activeSlot === slot.num;
            const base =
              slot.color === 'gold'
                ? 'bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950'
                : slot.color === 'red'
                  ? 'bg-gradient-to-br from-rose-500 to-red-700 text-white'
                  : 'bg-gradient-to-br from-slate-700 to-slate-950 text-white';
            return (
              <div
                key={slot.num}
                className={`h-14 rounded-2xl flex items-center justify-center font-mono font-black text-lg transition-all duration-100 ${base} ${
                  isLit
                    ? 'scale-105 ring-4 ring-white shadow-[0_0_22px_rgba(255,255,255,0.65)]'
                    : 'ring-1 ring-white/15 opacity-75'
                }`}
              >
                {slot.num}
              </div>
            );
          })}
        </div>

        <div className="w-full min-h-[42px] flex items-center justify-center">
          {spinning ? (
            <p className="text-xs font-extrabold text-amber-200 animate-pulse">Ball ghoom rahi hai...</p>
          ) : result ? (
            <ResultBanner
              won={result.won}
              text={`Landed on ${result.slot} (${result.color.toUpperCase()})`}
              amountText={result.won ? `+₹${result.payout.toFixed(2)}` : `-₹${result.stake.toFixed(0)}`}
            />
          ) : (
            <p className="text-xs text-slate-300 font-semibold">Color ya Gold 0 chuno aur spin karo</p>
          )}
        </div>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'red' as RltChoice, label: 'RED', sub: '2.0×', active: 'bg-gradient-to-b from-rose-400 to-red-700 text-white border-b-red-950' },
              { id: 'gold' as RltChoice, label: 'GOLD 0', sub: '8.0×', active: 'bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 border-b-amber-800' },
              { id: 'black' as RltChoice, label: 'BLACK', sub: '2.0×', active: 'bg-gradient-to-b from-slate-600 to-slate-900 text-white border-b-black' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={spinning}
              onClick={() => setPick(opt.id)}
              className={`min-h-[56px] rounded-2xl border-b-[4px] flex flex-col items-center justify-center cursor-pointer active:translate-y-[2px] active:border-b-[1px] ${
                pick === opt.id
                  ? opt.active
                  : 'bg-white/10 text-white border-b-black/40 ring-1 ring-white/10'
              }`}
            >
              <span className="text-xs font-black">{opt.label}</span>
              <span className="text-[10px] font-bold opacity-85">{opt.sub}</span>
            </button>
          ))}
        </div>

        <ArcadeStakePanel
          amountInput={amountInput}
          onAmountChange={setAmountInput}
          balance={props.balance}
          serviceFeePercent={props.serviceFeePercent}
          multiplier={mult}
          disabled={spinning}
          onRecharge={props.onRecharge}
          onAction={handleSpin}
          ctaIcon={<CircleDot className="w-4 h-4" />}
          ctaLabel={spinning ? 'Spinning...' : `Spin · ${pick.toUpperCase()} · ₹${Number(amountInput) || 0}`}
          ctaClass="bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 border-b-teal-900"
        />

        <ArcadeHistoryBar
          bets={visible}
          formatPick={(v) => v.replace(':', ' → #')}
          recentChips={visible.slice(0, 12).map((b) => {
            const numStr = b.selectionValue.split(':')[1] || '0';
            const num = Number(numStr);
            return (
              <span
                key={b.betId}
                className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-mono font-black ${
                  num === 0
                    ? 'bg-amber-400 text-slate-950'
                    : num % 2 === 1
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-900 text-white ring-1 ring-white/25'
                }`}
              >
                {numStr}
              </span>
            );
          })}
        />
      </div>
    </FullscreenGameShell>
  );
}
