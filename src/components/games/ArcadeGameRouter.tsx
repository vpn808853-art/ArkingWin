import { ArcadeGameSlug } from '../../services/instantGameCatalog';
import { BetOrder, ToastKind } from '../../types/game';
import { LiveAviatorGame } from './LiveAviatorGame';
import { ChickenRoadGame } from './ChickenRoadGame';
import {
  AndarBaharGame,
  DragonTigerGame,
  HighLowGame,
  RouletteMiniGame,
  SpinWheelGame,
} from './arcade/CardAndChanceGames';
import {
  GoldMinesGame,
  LuckySlotsGame,
  RockPaperScissorsGame,
  SkyRocketGame,
  ThreeCupsGame,
} from './arcade/ActionAndSkillGames';
import {
  DragonTowerGame,
  LuckyKenoGame,
  PlinkoGame,
  ScratchCardGame,
  SingleDieGame,
  TripleDiceGame,
} from './arcade/TableAndGridGames';
import {
  BlackjackGame,
  CardWarGame,
  ColorCardGame,
  Lucky7CardGame,
  MiniBaccaratGame,
  TeenPattiGame,
} from './arcade/CasinoCardGames';
import {
  BalloonPopGame,
  BullseyeDartGame,
  LimboGame,
  PenaltyKickGame,
  TreasureChestGame,
} from './arcade/ThrillArcadeGames';
import {
  ColorBlastGame,
  GoldenFishingGame,
  HorseRaceGame,
  JhandiMundaGame,
  LuckyDigitGame,
} from './arcade/DesiAndRaceGames';

interface ArcadeGameRouterProps {
  slug: ArcadeGameSlug;
  uid: string | null;
  balance: number;
  serviceFeePercent: number;
  bets: BetOrder[];
  onClose: () => void;
  onRecharge: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

export function ArcadeGameRouter(props: ArcadeGameRouterProps) {
  const { slug, ...gameProps } = props;
  switch (slug) {
    case 'live_aviator':
      return <LiveAviatorGame {...gameProps} />;
    case 'chicken_road':
      return <ChickenRoadGame {...gameProps} />;
    case 'aviator':
      return <SkyRocketGame {...gameProps} />;
    case 'mines':
      return <GoldMinesGame {...gameProps} />;
    case 'wheel':
      return <SpinWheelGame {...gameProps} />;
    case 'dragon':
      return <DragonTigerGame {...gameProps} />;
    case 'andar':
      return <AndarBaharGame {...gameProps} />;
    case 'hilo':
      return <HighLowGame {...gameProps} />;
    case 'roulette':
      return <RouletteMiniGame {...gameProps} />;
    case 'rps':
      return <RockPaperScissorsGame {...gameProps} />;
    case 'cups':
      return <ThreeCupsGame {...gameProps} />;
    case 'slots':
      return <LuckySlotsGame {...gameProps} />;
    case 'plinko':
      return <PlinkoGame {...gameProps} />;
    case 'tower':
      return <DragonTowerGame {...gameProps} />;
    case 'keno':
      return <LuckyKenoGame {...gameProps} />;
    case 'hilo_dice':
      return <SingleDieGame {...gameProps} />;
    case 'triple_dice':
      return <TripleDiceGame {...gameProps} />;
    case 'scratch':
      return <ScratchCardGame {...gameProps} />;
    case 'teen_patti':
      return <TeenPattiGame {...gameProps} />;
    case 'baccarat':
      return <MiniBaccaratGame {...gameProps} />;
    case 'lucky7_card':
      return <Lucky7CardGame {...gameProps} />;
    case 'color_card':
      return <ColorCardGame {...gameProps} />;
    case 'war':
      return <CardWarGame {...gameProps} />;
    case 'blackjack':
      return <BlackjackGame {...gameProps} />;
    case 'limbo':
      return <LimboGame {...gameProps} />;
    case 'goal':
      return <PenaltyKickGame {...gameProps} />;
    case 'dart':
      return <BullseyeDartGame {...gameProps} />;
    case 'balloon':
      return <BalloonPopGame {...gameProps} />;
    case 'treasure':
      return <TreasureChestGame {...gameProps} />;
    case 'jhandi':
      return <JhandiMundaGame {...gameProps} />;
    case 'matka_pick':
      return <LuckyDigitGame {...gameProps} />;
    case 'color_blast':
      return <ColorBlastGame {...gameProps} />;
    case 'horse_race':
      return <HorseRaceGame {...gameProps} />;
    case 'fish_catch':
      return <GoldenFishingGame {...gameProps} />;
  }
}
