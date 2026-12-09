import {
  BotOpponent,
  BrainProfile,
  ChessDNAProfile,
  MatchRecord,
  PieceType,
  PlayerStats,
  SkillLevel,
} from '../types/chess';
import { WeaknessReport } from './weaknessAnalysis';

const PIECE_NAMES: Record<PieceType, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

interface LegendArchetype {
  name: string;
  era: string;
  trait: string;
  weights: { agg: number; tact: number; endg: number };
}

const LEGENDS: LegendArchetype[] = [
  {
    name: 'Mikhail Tal',
    era: '8th World Champion',
    trait: 'Fearless sacrifices, king hunts, and chaotic tactical initiative.',
    weights: { agg: 92, tact: 88, endg: 62 },
  },
  {
    name: 'Garry Kasparov',
    era: '13th World Champion',
    trait: 'Relentless central pressure, deep opening prep, and dynamic energy.',
    weights: { agg: 84, tact: 86, endg: 78 },
  },
  {
    name: 'Bobby Fischer',
    era: '11th World Champion',
    trait: 'Crystal-clear calculation, precision captures, and ruthless conversion.',
    weights: { agg: 72, tact: 85, endg: 88 },
  },
  {
    name: 'José Capablanca',
    era: '3rd World Champion',
    trait: 'Effortless endgame technique, clean exchanges, and positional clarity.',
    weights: { agg: 50, tact: 74, endg: 95 },
  },
  {
    name: 'Tigran Petrosian',
    era: '9th World Champion',
    trait: 'Iron prophylaxis, unbreakable defense, and patient counterstrikes.',
    weights: { agg: 42, tact: 68, endg: 84 },
  },
];

export function computeChessDNA(
  stats: PlayerStats,
  brainProfile: BrainProfile,
  weaknessReport: WeaknessReport,
  matches: MatchRecord[]
): ChessDNAProfile {
  const axisMap = new Map(brainProfile.axes.map((a) => [a.key, a.score]));
  const tacticsAxis = axisMap.get('tactics') ?? 5;
  const endgameAxis = axisMap.get('endgame') ?? 5;
  const defenseAxis = axisMap.get('defense') ?? 5;
  const openingsAxis = axisMap.get('openings') ?? 5;
  const calcAxis = axisMap.get('calculation') ?? 5;

  // Analyze recent match aggression signals (checks, captures, sacrifices, game length)
  let totalPlayerMoves = 0;
  let aggressiveMoves = 0;
  for (const m of matches.slice(0, 12)) {
    const analysis = m.analysis ?? [];
    for (const mv of analysis) {
      if (mv.color !== m.playerColor) continue;
      totalPlayerMoves++;
      if (mv.san.includes('+') || mv.san.includes('x') || mv.san.includes('#')) {
        aggressiveMoves++;
      }
    }
  }

  const moveAggRatio = totalPlayerMoves > 8 ? aggressiveMoves / totalPlayerMoves : 0.28;
  const brilliancyBoost = Math.min(18, (stats.brilliancies?.length ?? 0) * 4.5);

  const aggression = Math.round(
    Math.max(
      24,
      Math.min(
        98,
        34 + moveAggRatio * 115 + (openingsAxis - 5) * 4 + brilliancyBoost - (defenseAxis - 5) * 2.5
      )
    )
  );

  const tacticalSharpness = Math.round(
    Math.max(
      28,
      Math.min(98, tacticsAxis * 7.2 + calcAxis * 2.6 + Math.min(12, stats.puzzlesSolved * 0.25))
    )
  );

  const endgameGrit = Math.round(
    Math.max(
      26,
      Math.min(
        98,
        endgameAxis * 7.5 + defenseAxis * 2.2 + Math.min(14, (stats.completedEndgameBosses?.length ?? 0) * 3.5)
      )
    )
  );

  // Favorite piece (most active / accurate non-pawn piece)
  const nonPawnPieces = weaknessReport.pieceStats.filter((p) => p.piece !== 'p' && p.moves > 0);
  const favoritePieceStat =
    nonPawnPieces.length > 0
      ? [...nonPawnPieces].sort((a, b) => b.accuracy * 0.6 + b.moves * 1.4 - (a.accuracy * 0.6 + a.moves * 1.4))[0]
      : weaknessReport.pieceStats[1]; // Knight default

  // Pick closest Legend Twin
  let bestLegend = LEGENDS[2];
  let smallestDist = Infinity;
  for (const leg of LEGENDS) {
    const d =
      Math.abs(aggression - leg.weights.agg) * 1.15 +
      Math.abs(tacticalSharpness - leg.weights.tact) +
      Math.abs(endgameGrit - leg.weights.endg);
    if (d < smallestDist) {
      smallestDist = d;
      bestLegend = leg;
    }
  }
  const legendSimilarity = Math.round(Math.max(64, Math.min(97, 98 - smallestDist * 0.34)));

  // Determine Archetype Title
  let archetype = 'Balanced Architect';
  let tagline = 'Harmonizes tactical pressure with disciplined positional control.';
  if (aggression >= 72 && tacticalSharpness >= 68) {
    archetype = 'Tactical Assassin';
    tagline = 'Hunts the king with forcing checks, sacrifices, and sharp calculation.';
  } else if (endgameGrit >= 72 && aggression <= 60) {
    archetype = 'Endgame Machine';
    tagline = 'Outlasts rivals in simplified battles and converts minimal edges.';
  } else if (defenseAxis >= tacticsAxis + 1.1) {
    archetype = 'Iron Sentinel';
    tagline = 'Neutralizes early threats before launching decisive counterattacks.';
  } else if (tacticalSharpness >= 75) {
    archetype = 'Pattern Virtuoso';
    tagline = 'Spots forks, pins, and concealed combinations ahead of schedule.';
  }

  // Build adaptive Shadow Clone bot calibrated to player's live rating & style
  const cloneElo = Math.max(650, Math.min(2450, stats.elo + 25));
  const depth = cloneElo < 900 ? 1 : cloneElo < 1350 ? 2 : cloneElo < 1850 ? 3 : 4;
  const blunderRate = cloneElo < 850 ? 0.32 : cloneElo < 1200 ? 0.16 : cloneElo < 1650 ? 0.06 : 0.01;
  const skillTier: SkillLevel =
    cloneElo < 950 ? 'Beginner' : cloneElo < 1450 ? 'Intermediate' : cloneElo < 1950 ? 'Advanced' : 'Pro';

  const shadowBot: BotOpponent = {
    id: 'bot-shadow-clone',
    name: 'Shadow Clone',
    title: `${archetype} Mirror`,
    elo: cloneElo,
    style: `Mirrors ${bestLegend.name} (${legendSimilarity}%)`,
    description: `Calibrated neural twin trained on your ${stats.averageAccuracy || 80}% accuracy and ${favoritePieceStat.label.toLowerCase()} tempo.`,
    skillTier,
    depth,
    blunderRate,
    bookDepth: cloneElo >= 1300 ? 4 : 2,
  };

  return {
    archetype,
    tagline,
    legendName: bestLegend.name,
    legendEra: bestLegend.era,
    legendSimilarity,
    legendTrait: bestLegend.trait,
    aggression,
    tacticalSharpness,
    endgameGrit,
    favoritePiece: favoritePieceStat.piece,
    favoritePieceLabel: PIECE_NAMES[favoritePieceStat.piece],
    shadowBot,
  };
}
