import { useEffect, useMemo, useRef, useState } from 'react';
import { FullscreenGameShell } from '../../FullscreenGameShell';
import { ARCADE_GAME_MAP, getArcadeSlugFromBetId } from '../../../services/instantGameCatalog';
import {
  cryptoRandomInt,
  playInstantArcadeRound,
} from '../../../services/instantGameService';
import { playRichSound } from '../../../services/soundService';
import { ArcadeHistoryBar, ArcadeStakePanel } from '../InstantGameControls';
import type { ArcadeGameProps } from './CardAndChanceGames';
import { DrawnCard, drawRandomCard, PlayingCard, rankLabel } from './PlayingCard';

function useSlugBets(bets: ArcadeGameProps['bets'], slug: string) {
  return useMemo(
    () => bets.filter((b) => getArcadeSlugFromBetId(b.betId) === slug),
    [bets, slug]
  );
}

function teenPattiScore(cards: DrawnCard[]): { tier: number; high: number; name: string } {
  const ranks = cards.map((c) => (c.rank === 1 ? 14 : c.rank)).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const sameSuit = suits[0] === suits[1] && suits[1] === suits[2];
  const isSeq = ranks[0] - 1 === ranks[1] && ranks[1] - 1 === ranks[2];
  if (ranks[0] === ranks[1] && ranks[1] === ranks[2]) return { tier: 5, high: ranks[0], name: 'TRAIL' };
  if (isSeq && sameSuit) return { tier: 4, high: ranks[0], name: 'PURE SEQ' };
  if (isSeq) return { tier: 3, high: ranks[0], name: 'SEQ' };
  if (sameSuit) return { tier: 2, high: ranks[0], name: 'COLOR' };
  if (ranks[0] === ranks[1] || ranks[1] === ranks[2]) return { tier: 1, high: ranks[1], name: 'PAIR' };
  return { tier: 0, high: ranks[0], name: 'HIGH CARD' };
}

// 7) TEEN PATTI RAPID (2.0x)
export function TeenPattiGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.teen_patti;
  const [pick, setPick] = useState<'player' | 'dealer'>('player');
  const [amountInput, setAmountInput] = useState('50');
  const [playing, setPlaying] = useState(false);
  const [pCards, setPCards] = useState<DrawnCard[]>([]);
  const [dCards, setDCards] = useState<DrawnCard[]>([]);
  const [msg, setMsg] = useState('');
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'teen_patti');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const handleDeal = async () => {
    if (playing) return;
    const amt = Number(amountInput);
    const p = [drawRandomCard(), drawRandomCard(), drawRandomCard()];
    const d = [drawRandomCard(), drawRandomCard(), drawRandomCard()];
    const ps = teenPattiScore(p);
    const ds = teenPattiScore(d);
    const winner: 'player' | 'dealer' =
      ps.tier > ds.tier || (ps.tier === ds.tier && ps.high >= ds.high) ? 'player' : 'dealer';
    const won = winner === pick;
    setPlaying(true);
    setMsg('');
    playRichSound('card');
    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'teen_patti',
        selectionValue: `${pick.toUpperCase()}:${winner[0].toUpperCase()}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Teen Patti ${pick}`,
        won,
        multiplier: 2.0,
        winningNumber: winner === 'player' ? 1 : 2,
        resultDescription: `${winner.toUpperCase()} (${winner === 'player' ? ps.name : ds.name})`,
      });
      timerRef.current = window.setTimeout(() => {
        setPCards(p);
        setDCards(d);
        setPlaying(false);
        setMsg(`${winner.toUpperCase()} Won (${winner === 'player' ? ps.name : ds.name}) · ${won ? `+₹${round.payout.toFixed(2)}` : `-₹${amt.toFixed(0)}`}`);
        playRichSound(won ? 'win' : 'lose');
        if (won) props.onToast('success', `Teen Patti Win! +₹${round.payout.toFixed(2)}`);
      }, 750);
    } catch (err) {
      setPlaying(false);
      props.onToast('error', 'Deal failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="3-Card Showdown · 2.0× Payout" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-4 flex-1 min-h-[250px] flex flex-col justify-center gap-4">
        <div>
          <p className="text-[10px] font-extrabold text-amber-300 text-center mb-1.5">DEALER</p>
          <div className="flex justify-center gap-2">
            {[0, 1, 2].map((i) => <PlayingCard key={i} size="sm" card={dCards[i] || null} hidden={playing || !dCards[i]} />)}
          </div>
        </div>
        <div>
          <p className="text-[10px] font-extrabold text-emerald-300 text-center mb-1.5">PLAYER</p>
          <div className="flex justify-center gap-2">
            {[0, 1, 2].map((i) => <PlayingCard key={i} size="sm" card={pCards[i] || null} hidden={playing || !pCards[i]} />)}
          </div>
        </div>
        <p className="text-xs font-extrabold text-center text-slate-100 min-h-[20px]">
          {playing ? 'Cards open ho rahe hain...' : msg || 'Player ya Dealer chuno aur Deal dabao'}
        </p>
      </div>

      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {(['player', 'dealer'] as const).map((s) => (
            <button key={s} type="button" onClick={() => setPick(s)} className={`min-h-[48px] rounded-2xl border-b-[4px] font-black text-xs uppercase cursor-pointer ${pick === s ? 'bg-amber-400 text-slate-950 border-amber-800' : 'bg-white/10 text-white border-black/30'}`}>
              {s} · 2×
            </button>
          ))}
        </div>
        <ArcadeStakePanel amountInput={amountInput} onAmountChange={setAmountInput} balance={props.balance} serviceFeePercent={props.serviceFeePercent} multiplier={2} disabled={playing} onRecharge={props.onRecharge} onAction={handleDeal} ctaLabel={`Deal 3 Cards · ₹${Number(amountInput) || 0}`} ctaClass="bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 border-b-teal-900" />
        <ArcadeHistoryBar bets={playing ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 8) MINI BACCARAT (Player 2x / Tie 8x / Banker 2x)
const baccVal = (r: number) => (r >= 10 ? 0 : r);
export function MiniBaccaratGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.baccarat;
  const [pick, setPick] = useState<'player' | 'tie' | 'banker'>('player');
  const [amountInput, setAmountInput] = useState('50');
  const [playing, setPlaying] = useState(false);
  const [cards, setCards] = useState<{ p: DrawnCard[]; b: DrawnCard[] }>({ p: [], b: [] });
  const [msg, setMsg] = useState('');
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'baccarat');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);
  const mult = pick === 'tie' ? 8.0 : 2.0;

  const handleDeal = async () => {
    if (playing) return;
    const amt = Number(amountInput);
    const p = [drawRandomCard(), drawRandomCard()];
    const b = [drawRandomCard(), drawRandomCard()];
    const pSum = (baccVal(p[0].rank) + baccVal(p[1].rank)) % 10;
    const bSum = (baccVal(b[0].rank) + baccVal(b[1].rank)) % 10;
    const winner: 'player' | 'tie' | 'banker' = pSum > bSum ? 'player' : bSum > pSum ? 'banker' : 'tie';
    const won = winner === pick;
    setPlaying(true);
    setMsg('');
    playRichSound('card');
    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'baccarat',
        selectionValue: `${pick.toUpperCase()}:${pSum}-${bSum}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Baccarat ${pick}`,
        won,
        multiplier: mult,
        winningNumber: pSum,
        resultDescription: `P:${pSum} vs B:${bSum}`,
      });
      timerRef.current = window.setTimeout(() => {
        setCards({ p, b });
        setPlaying(false);
        setMsg(`Player ${pSum} vs Banker ${bSum} · ${won ? `+₹${round.payout.toFixed(2)}` : `-₹${amt.toFixed(0)}`}`);
        playRichSound(won ? (winner === 'tie' ? 'jackpot' : 'win') : 'lose');
        if (won) props.onToast('success', `${winner.toUpperCase()} Won! +₹${round.payout.toFixed(2)}`);
      }, 750);
    } catch (err) {
      setPlaying(false);
      props.onToast('error', 'Deal failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="9 ke paas jeeto · Tie 8.0×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-4 flex-1 min-h-[240px] flex flex-col justify-center gap-4">
        <div className="flex justify-around gap-2">
          <div>
            <p className="text-[10px] font-extrabold text-sky-300 text-center mb-1">PLAYER</p>
            <div className="flex gap-1.5">
              {[0, 1].map((i) => <PlayingCard key={i} size="sm" card={cards.p[i] || null} hidden={playing || !cards.p[i]} />)}
            </div>
          </div>
          <div>
            <p className="text-[10px] font-extrabold text-rose-300 text-center mb-1">BANKER</p>
            <div className="flex gap-1.5">
              {[0, 1].map((i) => <PlayingCard key={i} size="sm" card={cards.b[i] || null} hidden={playing || !cards.b[i]} />)}
            </div>
          </div>
        </div>
        <p className="text-xs font-extrabold text-center text-slate-100">{playing ? 'Dealing...' : msg || 'Pick Player, Tie, or Banker'}</p>
      </div>
      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {([
            { id: 'player', label: 'PLAYER', sub: '2×' },
            { id: 'tie', label: 'TIE', sub: '8×' },
            { id: 'banker', label: 'BANKER', sub: '2×' },
          ] as const).map((o) => (
            <button key={o.id} type="button" onClick={() => setPick(o.id)} className={`min-h-[52px] rounded-2xl border-b-[4px] flex flex-col items-center justify-center cursor-pointer ${pick === o.id ? 'bg-cyan-400 text-slate-950 border-cyan-800' : 'bg-white/10 text-white border-black/30'}`}>
              <span className="text-xs font-black">{o.label}</span>
              <span className="text-[10px] font-bold">{o.sub}</span>
            </button>
          ))}
        </div>
        <ArcadeStakePanel amountInput={amountInput} onAmountChange={setAmountInput} balance={props.balance} serviceFeePercent={props.serviceFeePercent} multiplier={mult} disabled={playing} onRecharge={props.onRecharge} onAction={handleDeal} ctaLabel={`Deal · ${pick.toUpperCase()} · ₹${Number(amountInput) || 0}`} ctaClass="bg-gradient-to-b from-cyan-300 to-blue-600 text-slate-950 border-b-blue-950" />
        <ArcadeHistoryBar bets={playing ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 9) LUCKY 7 CARD (Below 7 = 2x, Exact 7 = 8x, Above 7 = 2x)
export function Lucky7CardGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.lucky7_card;
  const [pick, setPick] = useState<'down' | 'seven' | 'up'>('up');
  const [amountInput, setAmountInput] = useState('50');
  const [dealing, setDealing] = useState(false);
  const [card, setCard] = useState<DrawnCard | null>(null);
  const [msg, setMsg] = useState('');
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'lucky7_card');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);
  const mult = pick === 'seven' ? 8.0 : 2.0;

  const handleDeal = async () => {
    if (dealing) return;
    const amt = Number(amountInput);
    const drawn = drawRandomCard();
    const out: 'down' | 'seven' | 'up' = drawn.rank < 7 ? 'down' : drawn.rank === 7 ? 'seven' : 'up';
    const won = out === pick;
    setDealing(true);
    setMsg('');
    playRichSound('card');
    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'lucky7_card',
        selectionValue: `${pick.toUpperCase()}:${rankLabel(drawn.rank)}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Lucky 7 Card ${pick}`,
        won,
        multiplier: mult,
        winningNumber: drawn.rank % 10,
        resultDescription: `Drew ${rankLabel(drawn.rank)}`,
      });
      timerRef.current = window.setTimeout(() => {
        setCard(drawn);
        setDealing(false);
        setMsg(`Drew ${rankLabel(drawn.rank)}${drawn.suit} · ${won ? `+₹${round.payout.toFixed(2)}` : `-₹${amt.toFixed(0)}`}`);
        playRichSound(won ? (out === 'seven' ? 'jackpot' : 'win') : 'lose');
        if (won) props.onToast('success', `${rankLabel(drawn.rank)} Win! +₹${round.payout.toFixed(2)}`);
      }, 650);
    } catch (err) {
      setDealing(false);
      props.onToast('error', 'Deal failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="A–6 = 2× · Exact 7 = 8× · 8–K = 2×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-5 flex-1 min-h-[240px] flex flex-col items-center justify-center gap-4">
        <PlayingCard card={card} hidden={dealing || !card} size="lg" highlight={card?.rank === 7 ? 'gold' : 'none'} />
        <p className="text-xs font-extrabold text-slate-100">{dealing ? 'Drawing card...' : msg || 'Card 7 se chhota, barabar, ya bada?'}</p>
      </div>
      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {([
            { id: 'down', label: 'A – 6', sub: '2×' },
            { id: 'seven', label: 'EXACT 7', sub: '8×' },
            { id: 'up', label: '8 – K', sub: '2×' },
          ] as const).map((o) => (
            <button key={o.id} type="button" onClick={() => setPick(o.id)} className={`min-h-[54px] rounded-2xl border-b-[4px] flex flex-col items-center justify-center cursor-pointer ${pick === o.id ? 'bg-fuchsia-500 text-white border-fuchsia-950' : 'bg-white/10 text-white border-black/30'}`}>
              <span className="text-xs font-black">{o.label}</span>
              <span className="text-[10px] font-bold">{o.sub}</span>
            </button>
          ))}
        </div>
        <ArcadeStakePanel amountInput={amountInput} onAmountChange={setAmountInput} balance={props.balance} serviceFeePercent={props.serviceFeePercent} multiplier={mult} disabled={dealing} onRecharge={props.onRecharge} onAction={handleDeal} ctaLabel={`Draw Card · ₹${Number(amountInput) || 0}`} ctaClass="bg-gradient-to-b from-amber-300 to-fuchsia-600 text-slate-950 border-b-fuchsia-950" />
        <ArcadeHistoryBar bets={dealing ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 10) RED / BLACK CARD (+ Exact Suit 3.8x)
export function ColorCardGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.color_card;
  const [pick, setPick] = useState<'red' | 'black' | '♠' | '♥' | '♦' | '♣'>('red');
  const [amountInput, setAmountInput] = useState('50');
  const [dealing, setDealing] = useState(false);
  const [card, setCard] = useState<DrawnCard | null>(null);
  const [msg, setMsg] = useState('');
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'color_card');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);
  const mult = pick === 'red' || pick === 'black' ? 2.0 : 3.8;

  const handleDeal = async () => {
    if (dealing) return;
    const amt = Number(amountInput);
    const drawn = drawRandomCard();
    const isRed = drawn.suit === '♥' || drawn.suit === '♦';
    const won = pick === 'red' ? isRed : pick === 'black' ? !isRed : pick === drawn.suit;
    setDealing(true);
    setMsg('');
    playRichSound('card');
    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'color_card',
        selectionValue: `${pick === '♠' ? 'SPADE' : pick === '♥' ? 'HEART' : pick === '♦' ? 'DIAM' : pick === '♣' ? 'CLUB' : pick.toUpperCase()}:${won ? 'W' : 'L'}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Card ${pick}`,
        won,
        multiplier: mult,
        winningNumber: isRed ? 2 : 1,
        resultDescription: `${rankLabel(drawn.rank)}${drawn.suit}`,
      });
      timerRef.current = window.setTimeout(() => {
        setCard(drawn);
        setDealing(false);
        setMsg(`Drew ${rankLabel(drawn.rank)}${drawn.suit} · ${won ? `+₹${round.payout.toFixed(2)}` : `-₹${amt.toFixed(0)}`}`);
        playRichSound(won ? 'win' : 'lose');
      }, 600);
    } catch (err) {
      setDealing(false);
      props.onToast('error', 'Deal failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="Red/Black 2× · Exact Suit 3.8×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-5 flex-1 min-h-[230px] flex flex-col items-center justify-center gap-4">
        <PlayingCard card={card} hidden={dealing || !card} size="lg" />
        <p className="text-xs font-extrabold text-slate-100">{dealing ? 'Drawing...' : msg || 'Rang ya suit chuno aur draw karo'}</p>
      </div>
      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setPick('red')} className={`min-h-[44px] rounded-xl font-black text-xs border-b-[3px] cursor-pointer ${pick === 'red' ? 'bg-rose-500 text-white border-rose-900' : 'bg-white/10 text-rose-200 border-black/30'}`}>RED ♥♦ · 2×</button>
          <button type="button" onClick={() => setPick('black')} className={`min-h-[44px] rounded-xl font-black text-xs border-b-[3px] cursor-pointer ${pick === 'black' ? 'bg-slate-900 text-white ring-2 ring-white border-black' : 'bg-white/10 text-slate-200 border-black/30'}`}>BLACK ♠♣ · 2×</button>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {(['♠', '♥', '♦', '♣'] as const).map((s) => (
            <button key={s} type="button" onClick={() => setPick(s)} className={`min-h-[40px] rounded-xl text-lg font-black border-b-[3px] cursor-pointer ${pick === s ? 'bg-amber-400 text-slate-950 border-amber-700' : 'bg-white/10 text-white border-black/30'}`}>{s}</button>
          ))}
        </div>
        <ArcadeStakePanel amountInput={amountInput} onAmountChange={setAmountInput} balance={props.balance} serviceFeePercent={props.serviceFeePercent} multiplier={mult} disabled={dealing} onRecharge={props.onRecharge} onAction={handleDeal} ctaLabel={`Draw Card · ₹${Number(amountInput) || 0}`} ctaClass="bg-gradient-to-b from-rose-400 to-red-700 text-white border-b-red-950" />
        <ArcadeHistoryBar bets={dealing ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 11) CARD WAR (1v1 Highest Card · Tie = Refund)
export function CardWarGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.war;
  const [amountInput, setAmountInput] = useState('50');
  const [dealing, setDealing] = useState(false);
  const [cards, setCards] = useState<{ you: DrawnCard | null; bot: DrawnCard | null }>({ you: null, bot: null });
  const [msg, setMsg] = useState('');
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'war');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const handleBattle = async () => {
    if (dealing) return;
    const amt = Number(amountInput);
    const you = drawRandomCard();
    const bot = drawRandomCard();
    const yR = you.rank === 1 ? 14 : you.rank;
    const bR = bot.rank === 1 ? 14 : bot.rank;
    const tie = yR === bR;
    const won = yR > bR;
    setDealing(true);
    setMsg('');
    playRichSound('card');
    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'war',
        selectionValue: tie ? 'WAR:TIE' : won ? 'WAR:WIN' : 'WAR:LOSE',
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Card War ₹${amt}`,
        won: won || tie,
        multiplier: won ? 2.0 : tie ? 1.0 : 0,
        isRefund: tie,
        winningNumber: you.rank % 10,
        resultDescription: `${rankLabel(you.rank)} vs ${rankLabel(bot.rank)}`,
      });
      timerRef.current = window.setTimeout(() => {
        setCards({ you, bot });
        setDealing(false);
        setMsg(tie ? 'WAR TIE! 100% Refunded' : won ? `YOU WON! +₹${round.payout.toFixed(2)}` : `Dealer won (-₹${amt.toFixed(0)})`);
        playRichSound(won ? 'win' : tie ? 'tap' : 'lose');
      }, 650);
    } catch (err) {
      setDealing(false);
      props.onToast('error', 'Battle failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="Bada card jeetega · Tie = Refund!" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-5 flex-1 min-h-[240px] flex flex-col items-center justify-center gap-4">
        <div className="flex items-center gap-6">
          <PlayingCard card={cards.you} hidden={dealing || !cards.you} label="YOU" />
          <span className="text-lg font-black text-amber-300">VS</span>
          <PlayingCard card={cards.bot} hidden={dealing || !cards.bot} label="DEALER" />
        </div>
        <p className="text-xs font-extrabold text-slate-100">{dealing ? 'Battling...' : msg || 'Ace sabse bada · Tie pe refund'}</p>
      </div>
      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <ArcadeStakePanel amountInput={amountInput} onAmountChange={setAmountInput} balance={props.balance} serviceFeePercent={props.serviceFeePercent} multiplier={2} disabled={dealing} onRecharge={props.onRecharge} onAction={handleBattle} ctaLabel={`Draw War · ₹${Number(amountInput) || 0}`} ctaClass="bg-gradient-to-b from-orange-400 to-red-600 text-white border-b-red-950" />
        <ArcadeHistoryBar bets={dealing ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}

// 12) INSTANT 21 (BLACKJACK — Closest to 21 wins 2x, Natural 21 = 3x!)
function bjTotal(cards: DrawnCard[]): number {
  let sum = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 1) {
      aces++;
      sum += 11;
    } else if (c.rank >= 10) sum += 10;
    else sum += c.rank;
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return sum;
}

export function BlackjackGame(props: ArcadeGameProps) {
  const meta = ARCADE_GAME_MAP.blackjack;
  const [amountInput, setAmountInput] = useState('50');
  const [dealing, setDealing] = useState(false);
  const [pHand, setPHand] = useState<DrawnCard[]>([]);
  const [dHand, setDHand] = useState<DrawnCard[]>([]);
  const [msg, setMsg] = useState('');
  const timerRef = useRef<number | null>(null);
  const gameBets = useSlugBets(props.bets, 'blackjack');

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const handleDeal = async () => {
    if (dealing) return;
    const amt = Number(amountInput);
    const p = [drawRandomCard(), drawRandomCard()];
    const d = [drawRandomCard(), drawRandomCard()];
    const pt = bjTotal(p);
    const dt = bjTotal(d);
    const natural = pt === 21;
    const tie = pt === dt;
    const won = pt > dt;
    const mult = natural && !tie ? 3.0 : won ? 2.0 : tie ? 1.0 : 0;
    setDealing(true);
    setMsg('');
    playRichSound('card');
    try {
      const round = await playInstantArcadeRound({
        uid: props.uid,
        slug: 'blackjack',
        selectionValue: `21:${pt}v${dt}`,
        amount: amt,
        feePercent: props.serviceFeePercent,
        betDescription: `Instant 21 ₹${amt}`,
        won: won || tie,
        multiplier: mult,
        isRefund: tie,
        winningNumber: pt % 10,
        resultDescription: `You ${pt} vs Dealer ${dt}`,
      });
      timerRef.current = window.setTimeout(() => {
        setPHand(p);
        setDHand(d);
        setDealing(false);
        setMsg(`You ${pt} vs Dealer ${dt} · ${tie ? 'Tie Refund' : won ? `+₹${round.payout.toFixed(2)}` : `-₹${amt.toFixed(0)}`}`);
        playRichSound(natural ? 'jackpot' : won ? 'win' : tie ? 'tap' : 'lose');
      }, 700);
    } catch (err) {
      setDealing(false);
      props.onToast('error', 'Deal failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <FullscreenGameShell title={meta.title} subtitle="21 ke paas jeeto · Natural 21 = 3.0×" themeClass={meta.themeClass} balance={props.balance} onClose={props.onClose} onRecharge={props.onRecharge}>
      <div className="rounded-3xl bg-black/32 ring-1 ring-white/12 p-4 flex-1 min-h-[250px] flex flex-col justify-center gap-4">
        <div className="flex justify-around gap-2">
          <div>
            <p className="text-[10px] font-extrabold text-emerald-300 text-center mb-1">YOU {pHand.length ? `(${bjTotal(pHand)})` : ''}</p>
            <div className="flex gap-1.5">
              {[0, 1].map((i) => <PlayingCard key={i} size="sm" card={pHand[i] || null} hidden={dealing || !pHand[i]} />)}
            </div>
          </div>
          <div>
            <p className="text-[10px] font-extrabold text-amber-300 text-center mb-1">DEALER {dHand.length ? `(${bjTotal(dHand)})` : ''}</p>
            <div className="flex gap-1.5">
              {[0, 1].map((i) => <PlayingCard key={i} size="sm" card={dHand[i] || null} hidden={dealing || !dHand[i]} />)}
            </div>
          </div>
        </div>
        <p className="text-xs font-extrabold text-center text-slate-100">{dealing ? 'Dealing 21...' : msg || '21 ya sabse bada score jeetega'}</p>
      </div>
      <div className="rounded-3xl bg-white/6 ring-1 ring-white/12 p-3.5 space-y-3">
        <ArcadeStakePanel amountInput={amountInput} onAmountChange={setAmountInput} balance={props.balance} serviceFeePercent={props.serviceFeePercent} multiplier={3} winLabel="Nat 21 (3×)" disabled={dealing} onRecharge={props.onRecharge} onAction={handleDeal} ctaLabel={`Deal Instant 21 · ₹${Number(amountInput) || 0}`} ctaClass="bg-gradient-to-b from-yellow-200 to-emerald-500 text-slate-950 border-b-emerald-950" />
        <ArcadeHistoryBar bets={dealing ? gameBets.slice(1) : gameBets} />
      </div>
    </FullscreenGameShell>
  );
}
