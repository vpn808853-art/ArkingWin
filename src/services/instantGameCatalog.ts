export type ArcadeGameCategory = 'all' | 'crash' | 'cards' | 'dice' | 'arcade' | 'desi';

export type ArcadeGameSlug =
  | 'live_aviator'
  | 'chicken_road'
  // Existing 10
  | 'aviator'
  | 'mines'
  | 'wheel'
  | 'dragon'
  | 'andar'
  | 'hilo'
  | 'roulette'
  | 'rps'
  | 'cups'
  | 'slots'
  // 22 New Games
  | 'plinko'
  | 'tower'
  | 'keno'
  | 'hilo_dice'
  | 'triple_dice'
  | 'scratch'
  | 'teen_patti'
  | 'baccarat'
  | 'lucky7_card'
  | 'color_card'
  | 'war'
  | 'blackjack'
  | 'limbo'
  | 'goal'
  | 'dart'
  | 'balloon'
  | 'treasure'
  | 'jhandi'
  | 'matka_pick'
  | 'color_blast'
  | 'horse_race'
  | 'fish_catch';

export interface ArcadeGameMeta {
  slug: ArcadeGameSlug;
  category: Exclude<ArcadeGameCategory, 'all'>;
  title: string;
  shortTitle: string;
  tagline: string;
  maxMultLabel: string;
  cardBgClass: string;
  iconBgClass: string;
  borderClass: string;
  badgeClass: string;
  themeClass: string;
}

export const ARCADE_CATEGORIES: { id: ArcadeGameCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'crash', label: 'Crash' },
  { id: 'cards', label: 'Cards' },
  { id: 'dice', label: 'Dice & Grid' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'desi', label: 'Desi & Fun' },
];

export const ARCADE_GAMES: ArcadeGameMeta[] = [
  // Featured Live Aviator (Admin Controlled!)
  {
    slug: 'live_aviator',
    category: 'crash',
    title: 'Live Aviator · Plane',
    shortTitle: 'Live Aviator',
    tagline: 'Dual bet · Unlimited flight',
    maxMultLabel: '∞ LIVE',
    cardBgClass: 'bg-gradient-to-br from-[#2B0811] via-[#4A0D1C] to-[#1A0D1F]',
    iconBgClass: 'bg-gradient-to-br from-rose-400 to-red-600 text-white border-red-950',
    borderClass: 'border-b-[#190409]',
    badgeClass: 'bg-rose-400/20 text-rose-200',
    themeClass: 'bg-gradient-to-br from-[#12060B] via-[#1C0B12] to-[#0E0B14]',
  },
  // Featured Chicken Road (Highway Crossing Game!)
  {
    slug: 'chicken_road',
    category: 'arcade',
    title: 'Chicken Road · Highway',
    shortTitle: 'Chicken Road',
    tagline: 'Gaadi se bachke road paar karo · 9×',
    maxMultLabel: '9.0×',
    cardBgClass: 'bg-gradient-to-br from-[#162919] via-[#1F3A22] to-[#262A36]',
    iconBgClass: 'bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500 text-slate-950 border-amber-800',
    borderClass: 'border-b-[#0D1A0F]',
    badgeClass: 'bg-amber-400/25 text-amber-200',
    themeClass: 'bg-gradient-to-b from-[#14231A] via-[#1E242E] to-[#12161E]',
  },
  // Existing 10
  {
    slug: 'aviator',
    category: 'crash',
    title: 'Sky Rocket · Crash',
    shortTitle: 'Sky Rocket',
    tagline: 'Blast se pehle Cash Out',
    maxMultLabel: '9.0×',
    cardBgClass: 'bg-gradient-to-br from-[#0B1224] via-[#131E3A] to-[#1F1530]',
    iconBgClass: 'bg-gradient-to-br from-orange-400 to-rose-600 text-white border-rose-900',
    borderClass: 'border-b-[#070B18]',
    badgeClass: 'bg-orange-400/20 text-orange-200',
    themeClass: 'bg-gradient-to-br from-[#090F1E] via-[#111A32] to-[#1C122C]',
  },
  {
    slug: 'mines',
    category: 'dice',
    title: 'Gold Mines',
    shortTitle: 'Gold Mines',
    tagline: 'Diamond kholo, bomb se bacho',
    maxMultLabel: '8.5×',
    cardBgClass: 'bg-gradient-to-br from-[#0B1E1B] via-[#0F2C27] to-[#12382E]',
    iconBgClass: 'bg-gradient-to-br from-amber-300 to-yellow-500 text-slate-950 border-amber-800',
    borderClass: 'border-b-[#061210]',
    badgeClass: 'bg-amber-400/20 text-amber-200',
    themeClass: 'bg-gradient-to-br from-[#091916] via-[#0E2723] to-[#13322A]',
  },
  {
    slug: 'wheel',
    category: 'arcade',
    title: 'Fortune Spin Wheel',
    shortTitle: 'Spin Wheel',
    tagline: 'Chakri ghumao aur jeeto',
    maxMultLabel: '5.0×',
    cardBgClass: 'bg-gradient-to-br from-[#1D0F30] via-[#2B1646] to-[#3B1D5A]',
    iconBgClass: 'bg-gradient-to-br from-fuchsia-400 to-purple-600 text-white border-purple-950',
    borderClass: 'border-b-[#120820]',
    badgeClass: 'bg-fuchsia-400/20 text-fuchsia-200',
    themeClass: 'bg-gradient-to-br from-[#160B25] via-[#23123A] to-[#33184E]',
  },
  {
    slug: 'dragon',
    category: 'cards',
    title: 'Dragon vs Tiger',
    shortTitle: 'Dragon Tiger',
    tagline: 'Bada patta jeetega',
    maxMultLabel: '8.0×',
    cardBgClass: 'bg-gradient-to-br from-[#2B0C14] via-[#3D121D] to-[#1E1C36]',
    iconBgClass: 'bg-gradient-to-br from-rose-400 to-red-600 text-white border-red-950',
    borderClass: 'border-b-[#18050A]',
    badgeClass: 'bg-rose-400/20 text-rose-200',
    themeClass: 'bg-gradient-to-br from-[#230910] via-[#330F1A] to-[#19162B]',
  },
  {
    slug: 'andar',
    category: 'cards',
    title: 'Andar Bahar',
    shortTitle: 'Andar Bahar',
    tagline: 'Joker kahan aayega?',
    maxMultLabel: '2.0×',
    cardBgClass: 'bg-gradient-to-br from-[#07261C] via-[#0B3B2B] to-[#0E4A36]',
    iconBgClass: 'bg-gradient-to-br from-emerald-300 to-teal-500 text-slate-950 border-teal-800',
    borderClass: 'border-b-[#041711]',
    badgeClass: 'bg-emerald-400/20 text-emerald-200',
    themeClass: 'bg-gradient-to-br from-[#062018] via-[#0A3124] to-[#0C402F]',
  },
  {
    slug: 'hilo',
    category: 'cards',
    title: 'High / Low Card',
    shortTitle: 'High / Low',
    tagline: 'Agla card Bada ya Chhota?',
    maxMultLabel: '2.0×',
    cardBgClass: 'bg-gradient-to-br from-[#0B1C30] via-[#122B47] to-[#173A5C]',
    iconBgClass: 'bg-gradient-to-br from-sky-300 to-cyan-500 text-slate-950 border-cyan-800',
    borderClass: 'border-b-[#07111E]',
    badgeClass: 'bg-sky-400/20 text-sky-200',
    themeClass: 'bg-gradient-to-br from-[#081524] via-[#0E243C] to-[#143352]',
  },
  {
    slug: 'roulette',
    category: 'arcade',
    title: 'Mini Roulette',
    shortTitle: 'Roulette',
    tagline: 'Red, Black ya Gold 0',
    maxMultLabel: '8.0×',
    cardBgClass: 'bg-gradient-to-br from-[#16261E] via-[#1F352A] to-[#2B1D1B]',
    iconBgClass: 'bg-gradient-to-br from-emerald-400 to-amber-500 text-slate-950 border-emerald-900',
    borderClass: 'border-b-[#0B1510]',
    badgeClass: 'bg-amber-400/20 text-amber-200',
    themeClass: 'bg-gradient-to-br from-[#112019] via-[#1A2D24] to-[#241816]',
  },
  {
    slug: 'rps',
    category: 'desi',
    title: 'Rock Paper Scissors',
    shortTitle: 'Rock Paper',
    tagline: 'Tie pe 100% paisa wapas',
    maxMultLabel: '2.0×',
    cardBgClass: 'bg-gradient-to-br from-[#131733] via-[#1D234D] to-[#282D5F]',
    iconBgClass: 'bg-gradient-to-br from-indigo-300 to-sky-500 text-slate-950 border-indigo-900',
    borderClass: 'border-b-[#0B0E21]',
    badgeClass: 'bg-indigo-300/20 text-indigo-200',
    themeClass: 'bg-gradient-to-br from-[#0F122B] via-[#171D41] to-[#212654]',
  },
  {
    slug: 'cups',
    category: 'arcade',
    title: '3 Cups · Ball Find',
    shortTitle: '3 Cups',
    tagline: 'Ball kis cup mein hai?',
    maxMultLabel: '2.8×',
    cardBgClass: 'bg-gradient-to-br from-[#24140D] via-[#361E13] to-[#462617]',
    iconBgClass: 'bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 border-orange-900',
    borderClass: 'border-b-[#160B07]',
    badgeClass: 'bg-amber-400/20 text-amber-200',
    themeClass: 'bg-gradient-to-br from-[#1D100A] via-[#2C180F] to-[#3B2013]',
  },
  {
    slug: 'slots',
    category: 'arcade',
    title: 'Lucky 777 Slots',
    shortTitle: '777 Slots',
    tagline: 'Triple 7 pe 9× jackpot!',
    maxMultLabel: '9.0×',
    cardBgClass: 'bg-gradient-to-br from-[#280B24] via-[#3C1135] to-[#4B143D]',
    iconBgClass: 'bg-gradient-to-br from-yellow-200 via-amber-400 to-pink-500 text-slate-950 border-pink-900',
    borderClass: 'border-b-[#170515]',
    badgeClass: 'bg-yellow-400/20 text-yellow-200',
    themeClass: 'bg-gradient-to-br from-[#1F081C] via-[#310D2B] to-[#3F1033]',
  },
  // === 22 BRAND NEW GAMES ===
  {
    slug: 'plinko',
    category: 'dice',
    title: 'Plinko Drop',
    shortTitle: 'Plinko',
    tagline: 'Ball girao, bucket jeeto',
    maxMultLabel: '9.0×',
    cardBgClass: 'bg-gradient-to-br from-[#0F1B33] via-[#1B2C52] to-[#233966]',
    iconBgClass: 'bg-gradient-to-br from-cyan-300 to-blue-500 text-slate-950 border-blue-900',
    borderClass: 'border-b-[#091120]',
    badgeClass: 'bg-cyan-300/20 text-cyan-200',
    themeClass: 'bg-gradient-to-br from-[#0B1426] via-[#142342] to-[#1D2F54]',
  },
  {
    slug: 'tower',
    category: 'dice',
    title: 'Dragon Tower',
    shortTitle: 'Dragon Tower',
    tagline: '4 manzil chadho, 6× jeeto',
    maxMultLabel: '6.0×',
    cardBgClass: 'bg-gradient-to-br from-[#1D152C] via-[#2C2043] to-[#3A2757]',
    iconBgClass: 'bg-gradient-to-br from-violet-300 to-purple-600 text-white border-purple-950',
    borderClass: 'border-b-[#120D1B]',
    badgeClass: 'bg-violet-300/20 text-violet-200',
    themeClass: 'bg-gradient-to-br from-[#161022] via-[#231936] to-[#2F1F47]',
  },
  {
    slug: 'keno',
    category: 'dice',
    title: 'Lucky Keno',
    shortTitle: 'Keno',
    tagline: '3 number chuno · 9× max',
    maxMultLabel: '9.0×',
    cardBgClass: 'bg-gradient-to-br from-[#0A252C] via-[#113A44] to-[#164A55]',
    iconBgClass: 'bg-gradient-to-br from-teal-300 to-emerald-500 text-slate-950 border-emerald-900',
    borderClass: 'border-b-[#06181D]',
    badgeClass: 'bg-teal-300/20 text-teal-200',
    themeClass: 'bg-gradient-to-br from-[#081C22] via-[#0D2E36] to-[#123D46]',
  },
  {
    slug: 'hilo_dice',
    category: 'dice',
    title: 'Single Die · Odd / Even',
    shortTitle: 'Single Die',
    tagline: 'Odd/Even 2× · Exact 5.5×',
    maxMultLabel: '5.5×',
    cardBgClass: 'bg-gradient-to-br from-[#1E2538] via-[#2D3852] to-[#3B4666]',
    iconBgClass: 'bg-gradient-to-br from-amber-200 to-amber-500 text-slate-950 border-amber-800',
    borderClass: 'border-b-[#121622]',
    badgeClass: 'bg-amber-300/20 text-amber-200',
    themeClass: 'bg-gradient-to-br from-[#161B2B] via-[#222B40] to-[#2E3852]',
  },
  {
    slug: 'triple_dice',
    category: 'dice',
    title: 'Triple Dice · Sic Bo',
    shortTitle: 'Triple Dice',
    tagline: '3 dice: Chhota/Bada/Triple',
    maxMultLabel: '8.5×',
    cardBgClass: 'bg-gradient-to-br from-[#2C1420] via-[#401D2E] to-[#52243A]',
    iconBgClass: 'bg-gradient-to-br from-pink-300 to-rose-600 text-white border-rose-950',
    borderClass: 'border-b-[#1B0C14]',
    badgeClass: 'bg-pink-300/20 text-pink-200',
    themeClass: 'bg-gradient-to-br from-[#220F19] via-[#341624] to-[#431C2F]',
  },
  {
    slug: 'scratch',
    category: 'dice',
    title: 'Gold Scratch Card',
    shortTitle: 'Scratch Card',
    tagline: 'Card ghis kar 8× jeeto',
    maxMultLabel: '8.0×',
    cardBgClass: 'bg-gradient-to-br from-[#2D210B] via-[#453311] to-[#5A4216]',
    iconBgClass: 'bg-gradient-to-br from-yellow-200 to-amber-500 text-slate-950 border-amber-900',
    borderClass: 'border-b-[#1B1406]',
    badgeClass: 'bg-yellow-300/20 text-yellow-200',
    themeClass: 'bg-gradient-to-br from-[#221908] via-[#35280D] to-[#473410]',
  },
  {
    slug: 'teen_patti',
    category: 'cards',
    title: 'Teen Patti Rapid',
    shortTitle: 'Teen Patti',
    tagline: '3-card muqabla vs Dealer',
    maxMultLabel: '2.0×',
    cardBgClass: 'bg-gradient-to-br from-[#0F2A1A] via-[#174027] to-[#1E5332]',
    iconBgClass: 'bg-gradient-to-br from-amber-300 to-red-500 text-slate-950 border-red-900',
    borderClass: 'border-b-[#081A10]',
    badgeClass: 'bg-emerald-300/20 text-emerald-200',
    themeClass: 'bg-gradient-to-br from-[#0B2014] via-[#123320] to-[#18442A]',
  },
  {
    slug: 'baccarat',
    category: 'cards',
    title: 'Mini Baccarat',
    shortTitle: 'Baccarat',
    tagline: 'Player 2× · Tie 8× · Banker',
    maxMultLabel: '8.0×',
    cardBgClass: 'bg-gradient-to-br from-[#132135] via-[#1D3250] to-[#274066]',
    iconBgClass: 'bg-gradient-to-br from-emerald-300 to-cyan-500 text-slate-950 border-cyan-900',
    borderClass: 'border-b-[#0B1522]',
    badgeClass: 'bg-sky-300/20 text-sky-200',
    themeClass: 'bg-gradient-to-br from-[#0E1828] via-[#16263E] to-[#1E3252]',
  },
  {
    slug: 'lucky7_card',
    category: 'cards',
    title: 'Lucky 7 Card',
    shortTitle: 'Lucky 7 Card',
    tagline: 'Neeche 2× · 7 = 8× · Upar',
    maxMultLabel: '8.0×',
    cardBgClass: 'bg-gradient-to-br from-[#2B122A] via-[#3F1B3E] to-[#522250]',
    iconBgClass: 'bg-gradient-to-br from-amber-300 to-fuchsia-500 text-slate-950 border-fuchsia-950',
    borderClass: 'border-b-[#1B0A1A]',
    badgeClass: 'bg-fuchsia-300/20 text-fuchsia-200',
    themeClass: 'bg-gradient-to-br from-[#210D20] via-[#321532] to-[#421B41]',
  },
  {
    slug: 'color_card',
    category: 'cards',
    title: 'Red / Black Card',
    shortTitle: 'Red / Black',
    tagline: 'Rang 2× · Suit 3.8×',
    maxMultLabel: '3.8×',
    cardBgClass: 'bg-gradient-to-br from-[#1B1D24] via-[#2B1820] to-[#3B1822]',
    iconBgClass: 'bg-gradient-to-br from-rose-400 to-slate-800 text-white border-slate-950',
    borderClass: 'border-b-[#0F1014]',
    badgeClass: 'bg-rose-300/20 text-rose-200',
    themeClass: 'bg-gradient-to-br from-[#14161B] via-[#22141B] to-[#30141D]',
  },
  {
    slug: 'war',
    category: 'cards',
    title: 'Card War',
    shortTitle: 'Card War',
    tagline: '1v1 battle · Tie = Refund',
    maxMultLabel: '2.0×',
    cardBgClass: 'bg-gradient-to-br from-[#271611] via-[#3C221A] to-[#4D2A20]',
    iconBgClass: 'bg-gradient-to-br from-orange-300 to-red-600 text-white border-red-950',
    borderClass: 'border-b-[#170D0A]',
    badgeClass: 'bg-orange-300/20 text-orange-200',
    themeClass: 'bg-gradient-to-br from-[#1E100C] via-[#2F1A14] to-[#3E2219]',
  },
  {
    slug: 'blackjack',
    category: 'cards',
    title: 'Instant 21',
    shortTitle: 'Instant 21',
    tagline: '21 ke paas jeeto · 3× Nat',
    maxMultLabel: '3.0×',
    cardBgClass: 'bg-gradient-to-br from-[#0A1F18] via-[#103025] to-[#153F30]',
    iconBgClass: 'bg-gradient-to-br from-yellow-200 to-emerald-500 text-slate-950 border-emerald-900',
    borderClass: 'border-b-[#06130F]',
    badgeClass: 'bg-emerald-300/20 text-emerald-200',
    themeClass: 'bg-gradient-to-br from-[#071812] via-[#0C261D] to-[#113327]',
  },
  {
    slug: 'limbo',
    category: 'crash',
    title: 'Limbo Target',
    shortTitle: 'Limbo',
    tagline: 'Target set karo, upar niklo',
    maxMultLabel: '9.0×',
    cardBgClass: 'bg-gradient-to-br from-[#14112B] via-[#201C45] to-[#2B255E]',
    iconBgClass: 'bg-gradient-to-br from-lime-300 to-emerald-500 text-slate-950 border-emerald-900',
    borderClass: 'border-b-[#0C0A1B]',
    badgeClass: 'bg-lime-300/20 text-lime-200',
    themeClass: 'bg-gradient-to-br from-[#0F0D22] via-[#181536] to-[#221D4B]',
  },
  {
    slug: 'goal',
    category: 'arcade',
    title: 'Penalty Kick',
    shortTitle: 'Penalty Kick',
    tagline: 'Keeper se bachke goal maaro',
    maxMultLabel: '1.9×',
    cardBgClass: 'bg-gradient-to-br from-[#0D2B19] via-[#144226] to-[#1B5733]',
    iconBgClass: 'bg-gradient-to-br from-white to-emerald-400 text-slate-950 border-emerald-800',
    borderClass: 'border-b-[#071A0F]',
    badgeClass: 'bg-emerald-300/20 text-emerald-200',
    themeClass: 'bg-gradient-to-br from-[#092113] via-[#0F351E] to-[#154629]',
  },
  {
    slug: 'dart',
    category: 'arcade',
    title: 'Bullseye Dart',
    shortTitle: 'Bullseye',
    tagline: 'Beech mein maaro, 8× jeeto',
    maxMultLabel: '8.0×',
    cardBgClass: 'bg-gradient-to-br from-[#2B0E17] via-[#401522] to-[#521C2C]',
    iconBgClass: 'bg-gradient-to-br from-amber-300 to-rose-500 text-slate-950 border-rose-950',
    borderClass: 'border-b-[#1A080E]',
    badgeClass: 'bg-rose-300/20 text-rose-200',
    themeClass: 'bg-gradient-to-br from-[#210A11] via-[#32101B] to-[#421523]',
  },
  {
    slug: 'balloon',
    category: 'crash',
    title: 'Balloon Pop',
    shortTitle: 'Balloon Pop',
    tagline: 'Phutne se pehle Cash Out',
    maxMultLabel: '8.5×',
    cardBgClass: 'bg-gradient-to-br from-[#231032] via-[#36194D] to-[#492266]',
    iconBgClass: 'bg-gradient-to-br from-pink-300 to-fuchsia-600 text-white border-fuchsia-950',
    borderClass: 'border-b-[#15091F]',
    badgeClass: 'bg-pink-300/20 text-pink-200',
    themeClass: 'bg-gradient-to-br from-[#1B0C27] via-[#2A133C] to-[#3A1A52]',
  },
  {
    slug: 'treasure',
    category: 'arcade',
    title: 'Treasure Chests',
    shortTitle: 'Chests',
    tagline: '4 sandook: 6× Crown!',
    maxMultLabel: '6.0×',
    cardBgClass: 'bg-gradient-to-br from-[#26180B] via-[#3B2611] to-[#4E3216]',
    iconBgClass: 'bg-gradient-to-br from-amber-200 to-orange-500 text-slate-950 border-orange-950',
    borderClass: 'border-b-[#170F07]',
    badgeClass: 'bg-amber-300/20 text-amber-200',
    themeClass: 'bg-gradient-to-br from-[#1D1208] via-[#2E1E0D] to-[#3F2811]',
  },
  {
    slug: 'jhandi',
    category: 'desi',
    title: 'Jhandi Munda',
    shortTitle: 'Jhandi Munda',
    tagline: '3 symbol dice · 8× max',
    maxMultLabel: '8.0×',
    cardBgClass: 'bg-gradient-to-br from-[#2D140E] via-[#451F16] to-[#5B291D]',
    iconBgClass: 'bg-gradient-to-br from-orange-300 to-amber-500 text-slate-950 border-amber-950',
    borderClass: 'border-b-[#1B0C08]',
    badgeClass: 'bg-orange-300/20 text-orange-200',
    themeClass: 'bg-gradient-to-br from-[#220F0A] via-[#361811] to-[#492017]',
  },
  {
    slug: 'matka_pick',
    category: 'desi',
    title: 'Lucky Digit 0–9',
    shortTitle: 'Lucky Digit',
    tagline: 'Exact 9× · Odd/Even 2×',
    maxMultLabel: '9.0×',
    cardBgClass: 'bg-gradient-to-br from-[#171230] via-[#251C4D] to-[#332766]',
    iconBgClass: 'bg-gradient-to-br from-yellow-200 to-amber-500 text-slate-950 border-amber-900',
    borderClass: 'border-b-[#0E0B1E]',
    badgeClass: 'bg-yellow-300/20 text-yellow-200',
    themeClass: 'bg-gradient-to-br from-[#120E26] via-[#1D163D] to-[#281F52]',
  },
  {
    slug: 'color_blast',
    category: 'desi',
    title: 'Colour Blast',
    shortTitle: 'Colour Blast',
    tagline: 'Rang chuno, 5× tak jeeto',
    maxMultLabel: '5.0×',
    cardBgClass: 'bg-gradient-to-br from-[#1F1233] via-[#2D1A4A] to-[#1A2F4A]',
    iconBgClass: 'bg-gradient-to-br from-rose-400 via-violet-400 to-emerald-400 text-slate-950 border-indigo-950',
    borderClass: 'border-b-[#120A1F]',
    badgeClass: 'bg-violet-300/20 text-violet-200',
    themeClass: 'bg-gradient-to-br from-[#180E28] via-[#23143B] to-[#14253B]',
  },
  {
    slug: 'horse_race',
    category: 'desi',
    title: 'Mini Horse Race',
    shortTitle: 'Horse Race',
    tagline: '4 ghode race · 3.6× win',
    maxMultLabel: '3.6×',
    cardBgClass: 'bg-gradient-to-br from-[#162814] via-[#223F1F] to-[#2E542A]',
    iconBgClass: 'bg-gradient-to-br from-amber-300 to-lime-500 text-slate-950 border-lime-900',
    borderClass: 'border-b-[#0D180C]',
    badgeClass: 'bg-lime-300/20 text-lime-200',
    themeClass: 'bg-gradient-to-br from-[#111F10] via-[#1B3219] to-[#254422]',
  },
  {
    slug: 'fish_catch',
    category: 'desi',
    title: 'Golden Fishing',
    shortTitle: 'Fishing',
    tagline: 'Whale pakdo, 8.5× jeeto',
    maxMultLabel: '8.5×',
    cardBgClass: 'bg-gradient-to-br from-[#071E36] via-[#0B3054] to-[#0E426E]',
    iconBgClass: 'bg-gradient-to-br from-cyan-200 to-sky-500 text-slate-950 border-sky-900',
    borderClass: 'border-b-[#041222]',
    badgeClass: 'bg-cyan-300/20 text-cyan-200',
    themeClass: 'bg-gradient-to-br from-[#051729] via-[#092642] to-[#0C3559]',
  },
];

export const ARCADE_GAME_MAP: Record<ArcadeGameSlug, ArcadeGameMeta> = ARCADE_GAMES.reduce(
  (acc, item) => {
    acc[item.slug] = item;
    return acc;
  },
  {} as Record<ArcadeGameSlug, ArcadeGameMeta>
);

const SORTED_SLUGS = [...ARCADE_GAMES]
  .map((g) => g.slug)
  .sort((a, b) => b.length - a.length);

export function getArcadeSlugFromBetId(betId?: string): ArcadeGameSlug | null {
  if (!betId) return null;
  for (const slug of SORTED_SLUGS) {
    if (betId.startsWith(`${slug}_`)) {
      return slug;
    }
  }
  return null;
}
