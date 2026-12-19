import {
  BotOpponent,
  KnockoutCupState,
  LuxuryFinishId,
  MatchRecord,
  MedalId,
  PieceColor,
  PlayerStats,
} from '../types/chess';
import { BOT_OPPONENTS } from '../data/opponents';

export interface MedalSpec {
  id: MedalId;
  title: string;
  subtitle: string;
  howToEarn: string;
}

export const PRESTIGE_MEDALS: MedalSpec[] = [
  {
    id: 'giant_slayer',
    title: 'Giant Slayer',
    subtitle: 'Upset a higher master',
    howToEarn: 'Beat a bot rated 300+ ELO above you',
  },
  {
    id: 'comeback_king',
    title: 'Comeback King',
    subtitle: 'Defied lost odds',
    howToEarn: 'Win after dropping below 15% win probability',
  },
  {
    id: 'flawless',
    title: 'Flawless',
    subtitle: 'Machine precision',
    howToEarn: 'Win a match with 95%+ accuracy',
  },
  {
    id: 'iron_clock',
    title: 'Iron Clock',
    subtitle: 'Ice under pressure',
    howToEarn: 'Win a timed match with under 5 seconds left',
  },
  {
    id: 'streak_5',
    title: 'Relentless',
    subtitle: 'Five in a row',
    howToEarn: 'Reach a 5-game winning streak',
  },
  {
    id: 'cup_champion',
    title: 'Cup Champion',
    subtitle: 'Knockout victor',
    howToEarn: 'Conquer the 8-Bot Knockout Cup',
  },
  {
    id: 'opening_sage',
    title: 'Opening Sage',
    subtitle: 'Book perfection',
    howToEarn: 'Earn 3 stars on any opening line',
  },
  {
    id: 'blunder_hunter',
    title: 'Blunder Hunter',
    subtitle: 'Turned scars to skill',
    howToEarn: 'Clear 10 drills in My Blunder Deck',
  },
];

export interface BlunderDeckItem {
  key: string;
  matchId: string;
  opponentName: string;
  opponentElo: number;
  playerColor: PieceColor;
  fenBefore: string;
  moveNumber: number;
  mistakeSan: string;
  betterSan: string;
  betterFrom: string;
  betterTo: string;
  quality: 'Mistake' | 'Blunder';
  comment: string;
  dateIso: string;
}

export function extractBlunderDeck(matches: MatchRecord[]): BlunderDeckItem[] {
  const out: BlunderDeckItem[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    if (!m.analysis || m.analysis.length === 0) continue;
    for (const mv of m.analysis) {
      if (
        mv.color !== m.playerColor ||
        (mv.quality !== 'Blunder' && mv.quality !== 'Mistake') ||
        !mv.bestMoveSan ||
        mv.bestMoveSan === mv.san
      ) {
        continue;
      }
      const key = `${m.id}-${mv.ply}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        key,
        matchId: m.id,
        opponentName: m.opponentName,
        opponentElo: m.opponentElo,
        playerColor: m.playerColor,
        fenBefore: mv.fenBefore,
        moveNumber: mv.moveNumber,
        mistakeSan: mv.san,
        betterSan: mv.bestMoveSan,
        betterFrom: mv.bestMoveFrom,
        betterTo: mv.bestMoveTo,
        quality: mv.quality,
        comment: mv.comment,
        dateIso: m.dateIso,
      });
    }
  }
  return out;
}

export interface RankProgressInfo {
  currentTitle: string;
  nextTitle: string | null;
  progressPct: number;
  pointsNeeded: number;
}

const RANK_TIERS = [
  { min: 0, title: 'Stone Initiate' },
  { min: 4.8, title: 'Marble Tactician' },
  { min: 6.2, title: 'Obsidian Strategist' },
  { min: 7.5, title: 'Shadow Master' },
  { min: 8.8, title: 'Grand Architect' },
];

export function computeNextRankProgress(overallScore: number): RankProgressInfo {
  let idx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (overallScore >= RANK_TIERS[i].min) idx = i;
  }
  const current = RANK_TIERS[idx];
  const next = RANK_TIERS[idx + 1] ?? null;
  if (!next) {
    return {
      currentTitle: current.title,
      nextTitle: null,
      progressPct: 100,
      pointsNeeded: 0,
    };
  }
  const span = Math.max(0.1, next.min - current.min);
  const pct = Math.max(0, Math.min(100, ((overallScore - current.min) / span) * 100));
  return {
    currentTitle: current.title,
    nextTitle: next.title,
    progressPct: Math.round(pct),
    pointsNeeded: Math.max(0.01, Math.round((next.min - overallScore) * 100) / 100),
  };
}

export function buildKnockoutCup(playerElo: number): {
  cup: KnockoutCupState;
  firstOpponent: BotOpponent;
} {
  const sorted = [...BOT_OPPONENTS].sort((a, b) => a.elo - b.elo);
  let center = sorted.findIndex((b) => b.elo >= playerElo);
  if (center < 0) center = sorted.length - 1;

  const qfIdx = Math.max(0, Math.min(sorted.length - 1, center - 1));
  const sfIdx = Math.max(0, Math.min(sorted.length - 1, center));
  const fIdx = Math.max(0, Math.min(sorted.length - 1, center + 1));

  const qf = sorted[qfIdx];
  const sf = sorted[sfIdx];
  const fin = sorted[fIdx];

  const bracketNames = [
    'You',
    qf.name,
    sorted[Math.max(0, qfIdx - 1)].name,
    sf.name,
    sorted[Math.min(sorted.length - 1, sfIdx + 1)].name,
    sorted[Math.max(0, center - 2)].name,
    sorted[Math.min(sorted.length - 1, center + 2)].name,
    fin.name,
  ];

  return {
    cup: {
      active: true,
      round: 1,
      opponentIds: [qf.id, sf.id, fin.id],
      bracketNames,
      defeatedCount: 0,
    },
    firstOpponent: qf,
  };
}

export interface FinishThemePalette {
  accent: string;
  accentStrong: string;
  accentSoft: string;
  glowRgba: string;
  bgTintRgba: string;
  dustColor: string;
  label: string;
}

export function getFinishThemePalette(id: LuxuryFinishId): FinishThemePalette {
  switch (id) {
    case 'titanium':
      return {
        accent: '#C9D6E6',
        accentStrong: '#E6EEF8',
        accentSoft: '#9BB0C9',
        glowRgba: 'rgba(176, 200, 228, 0.24)',
        bgTintRgba: 'rgba(16, 24, 38, 0.26)',
        dustColor: 'rgba(206, 222, 242, 0.52)',
        label: 'Titanium',
      };
    case 'quartz':
      return {
        accent: '#D5DEFA',
        accentStrong: '#EEF2FF',
        accentSoft: '#A9B8E6',
        glowRgba: 'rgba(182, 198, 244, 0.26)',
        bgTintRgba: 'rgba(18, 22, 44, 0.28)',
        dustColor: 'rgba(218, 228, 255, 0.55)',
        label: 'Quartz',
      };
    case 'chrome':
      return {
        accent: '#E4E7EE',
        accentStrong: '#FFFFFF',
        accentSoft: '#B2B7C4',
        glowRgba: 'rgba(225, 228, 236, 0.24)',
        bgTintRgba: 'rgba(12, 13, 18, 0.24)',
        dustColor: 'rgba(240, 242, 248, 0.5)',
        label: 'Chrome',
      };
    case 'obsidian':
    default:
      return {
        accent: '#EAD5A8',
        accentStrong: '#F7E7C0',
        accentSoft: '#DFC083',
        glowRgba: 'rgba(234, 213, 168, 0.24)',
        bgTintRgba: 'rgba(28, 20, 8, 0.16)',
        dustColor: 'rgba(244, 220, 160, 0.52)',
        label: 'Obsidian',
      };
  }
}

export function evaluateMatchMedals(params: {
  stats: PlayerStats;
  result: 'win' | 'loss' | 'draw';
  opponentElo: number;
  playerEloBefore: number;
  minWinPctSeen: number;
  accuracy: number;
  playerTimeRemaining: number;
  isTimed: boolean;
  cupConquered: boolean;
  newStreak: number;
  earnedThreeStarOpening: boolean;
}): MedalId[] {
  const existing = new Set<MedalId>(params.stats.medals ?? []);
  const newlyEarned: MedalId[] = [];
  const grant = (id: MedalId) => {
    if (!existing.has(id)) {
      existing.add(id);
      newlyEarned.push(id);
    }
  };

  if (params.result === 'win') {
    if (params.opponentElo >= params.playerEloBefore + 300) grant('giant_slayer');
    if (params.minWinPctSeen <= 15) grant('comeback_king');
    if (params.accuracy >= 95) grant('flawless');
    if (params.isTimed && params.playerTimeRemaining > 0 && params.playerTimeRemaining < 5) {
      grant('iron_clock');
    }
    if (params.newStreak >= 5) grant('streak_5');
    if (params.cupConquered) grant('cup_champion');
  }
  if (params.earnedThreeStarOpening) grant('opening_sage');
  if ((params.stats.clearedBlunderKeys?.length ?? 0) >= 10) grant('blunder_hunter');

  return newlyEarned;
}
