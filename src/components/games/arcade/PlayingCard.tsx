import { cryptoRandomInt } from '../../../services/instantGameService';

export type CardSuit = '♠' | '♥' | '♦' | '♣';

export interface DrawnCard {
  rank: number; // 1 (Ace) .. 13 (King)
  suit: CardSuit;
}

const SUITS: CardSuit[] = ['♠', '♥', '♦', '♣'];

export function rankLabel(rank: number): string {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export function drawRandomCard(): DrawnCard {
  return {
    rank: cryptoRandomInt(13) + 1,
    suit: SUITS[cryptoRandomInt(4)],
  };
}

export function isRedSuit(suit: CardSuit): boolean {
  return suit === '♥' || suit === '♦';
}

interface PlayingCardProps {
  card: DrawnCard | null;
  hidden?: boolean;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  highlight?: 'none' | 'win' | 'lose' | 'gold';
}

export function PlayingCard({
  card,
  hidden = false,
  label,
  size = 'md',
  highlight = 'none',
}: PlayingCardProps) {
  const sizeClass =
    size === 'sm'
      ? 'w-12 h-16 rounded-xl p-1.5'
      : size === 'lg'
        ? 'w-24 h-34 sm:w-28 sm:h-40 rounded-2xl p-2.5'
        : 'w-20 h-28 sm:w-24 sm:h-32 rounded-2xl p-2';

  const ringClass =
    highlight === 'win'
      ? 'ring-2 ring-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.55)]'
      : highlight === 'lose'
        ? 'ring-2 ring-rose-400/70 opacity-85'
        : highlight === 'gold'
          ? 'ring-2 ring-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.5)]'
          : 'ring-1 ring-white/20 shadow-[0_12px_24px_-8px_rgba(0,0,0,0.65)]';

  return (
    <div className="flex flex-col items-center gap-1.5">
      {label && (
        <span className="text-[10px] font-extrabold tracking-wide text-slate-200 uppercase">
          {label}
        </span>
      )}
      {hidden || !card ? (
        <div
          className={`${sizeClass} ${ringClass} bg-gradient-to-br from-rose-700 via-red-800 to-amber-900 border-2 border-amber-200/70 flex items-center justify-center transition-transform duration-300`}
        >
          <div className="w-full h-full rounded-lg border border-amber-300/40 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.08)_0,rgba(255,255,255,0.08)_4px,transparent_4px,transparent_8px)] flex items-center justify-center">
            <span className="text-amber-200/90 font-black text-base">A</span>
          </div>
        </div>
      ) : (
        <div
          className={`${sizeClass} ${ringClass} bg-gradient-to-br from-white via-slate-50 to-slate-200 flex flex-col justify-between transition-transform duration-300 select-none`}
        >
          <div
            className={`leading-none font-black font-mono ${
              size === 'sm' ? 'text-xs' : 'text-sm sm:text-base'
            } ${isRedSuit(card.suit) ? 'text-rose-600' : 'text-slate-900'}`}
          >
            {rankLabel(card.rank)}
            <span className="ml-0.5">{card.suit}</span>
          </div>
          <div
            className={`text-center leading-none ${
              size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-4xl' : 'text-3xl'
            } ${isRedSuit(card.suit) ? 'text-rose-600' : 'text-slate-900'}`}
          >
            {card.suit}
          </div>
          <div
            className={`text-right leading-none font-black font-mono rotate-180 ${
              size === 'sm' ? 'text-xs' : 'text-sm sm:text-base'
            } ${isRedSuit(card.suit) ? 'text-rose-600' : 'text-slate-900'}`}
          >
            {rankLabel(card.rank)}
            <span className="ml-0.5">{card.suit}</span>
          </div>
        </div>
      )}
    </div>
  );
}
