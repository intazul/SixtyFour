import { BrainProfile, GhostOverlayMode, MatchRecord, PlayerStats } from '../types/chess';
import { PUZZLES } from '../data/puzzles';
import { TRAINING_MODULES } from '../data/training';
import { GRANDMASTER_STUDIES } from '../data/grandmasters';

function clampScore(v: number): number {
  return Math.round(Math.max(1.0, Math.min(10.0, v)) * 10) / 10;
}

export function getRankTitle(overallScore: number): string {
  if (overallScore >= 8.8) return 'Grand Architect';
  if (overallScore >= 7.5) return 'Shadow Master';
  if (overallScore >= 6.2) return 'Obsidian Strategist';
  if (overallScore >= 4.8) return 'Marble Tactician';
  return 'Stone Initiate';
}

export function getGhostOverlayScores(
  mode: GhostOverlayMode,
  stats: PlayerStats,
  currentAxes: { key: string; score: number }[]
): Record<string, number> | null {
  if (mode === 'off') return null;

  if (mode === 'tal') {
    return {
      openings: 8.6,
      tactics: 9.9,
      precision: 8.2,
      endgame: 8.1,
      defense: 7.4,
      calculation: 9.8,
    };
  }

  if (mode === 'capablanca') {
    return {
      openings: 8.4,
      tactics: 8.7,
      precision: 9.7,
      endgame: 9.9,
      defense: 9.6,
      calculation: 8.9,
    };
  }

  // 'peak'
  const out: Record<string, number> = {};
  for (const ax of currentAxes) {
    const storedPeak = stats.peakAxes?.[ax.key] ?? ax.score;
    out[ax.key] = Math.max(ax.score, storedPeak);
  }
  return out;
}

/**
 * Computes the 6-axis Hexagon Progression decimal scores (0.0 - 10.0)
 * and overall Brain Score decimal (e.g. 5.84) from offline career stats.
 */
export function computeBrainProfile(stats: PlayerStats, matches: MatchRecord[]): BrainProfile {
  const totalLessons = TRAINING_MODULES.reduce((acc, m) => acc + m.lessons.length, 0);
  const totalStudies = GRANDMASTER_STUDIES.length;
  const masterclassesDone = stats.completedMasterclasses?.length ?? 0;

  // 1. Openings
  const openingBaseline = ((stats.elo - 400) / 2000) * 6.3;
  const lessonBonus = (stats.completedLessons.length / Math.max(1, totalLessons)) * 2.1;
  const gmBonus = (masterclassesDone / Math.max(1, totalStudies)) * 1.4;
  const openings = clampScore(2.4 + openingBaseline + lessonBonus + gmBonus);

  // 2. Tactics (Puzzle ELO, solved count, Rush high score, Brilliancies)
  const puzzleNorm = ((stats.puzzleElo - 500) / 1900) * 6.5;
  const solvedBonus = Math.min(1.6, (stats.puzzlesSolved / Math.max(1, PUZZLES.length)) * 1.6);
  const rushBonus = Math.min(0.8, (stats.rushBestScore ?? 0) * 0.08);
  const tactics = clampScore(2.2 + puzzleNorm + solvedBonus + rushBonus);

  // 3. Precision
  const accBase = stats.gamesPlayed > 0 ? (stats.averageAccuracy / 100) * 9.6 : 4.8;
  const precision = clampScore(accBase);

  // 4. Calculation (ELO + win streak + brilliancies + gauntlet)
  const eloCalc = ((stats.elo - 400) / 2000) * 6.8;
  const streakBonus = Math.min(1.4, stats.bestStreak * 0.24 + stats.puzzleStreak * 0.14);
  const brilliancyBonus = Math.min(0.7, (stats.brilliancies?.length ?? 0) * 0.18);
  const calculation = clampScore(2.3 + eloCalc + streakBonus + brilliancyBonus);

  // 5. Defense
  const totalBlunders = matches.reduce((sum, m) => {
    const blunders = (m.analysis ?? []).filter(
      (mv) => mv.color === m.playerColor && mv.quality === 'Blunder'
    ).length;
    return sum + blunders;
  }, 0);
  const avgBlunders = matches.length > 0 ? totalBlunders / matches.length : 1.5;
  const defense = clampScore(3.2 + ((stats.elo - 400) / 2000) * 5.2 - avgBlunders * 0.45 + 1.1);

  // 6. Endgame
  const winRatio = stats.gamesPlayed > 0 ? stats.wins / stats.gamesPlayed : 0.45;
  const gauntletBoost = Math.min(0.8, (stats.gauntletBestStage ?? 0) * 0.15);
  const endgame = clampScore(2.4 + winRatio * 4.0 + ((stats.elo - 400) / 2000) * 3.1 + gauntletBoost);

  const axes = [
    {
      key: 'openings',
      label: 'Openings',
      score: openings,
      description: 'Driven by Grandmaster opening masterclasses, development drills, and match rating.',
    },
    {
      key: 'tactics',
      label: 'Tactics',
      score: tactics,
      description: 'Shaped by Tactical Puzzles, 90-Second Rush combos, and Puzzle ELO.',
    },
    {
      key: 'precision',
      label: 'Precision',
      score: precision,
      description: 'Measured directly by your move-by-move engine accuracy across completed games.',
    },
    {
      key: 'endgame',
      label: 'Endgame',
      score: endgame,
      description: 'Earned through winning conversions, Lucena/Philidor study, and Gauntlet depth.',
    },
    {
      key: 'defense',
      label: 'Defense',
      score: defense,
      description: 'Reflects low blunder rate, Time-Machine rescues, and resilient holding.',
    },
    {
      key: 'calculation',
      label: 'Calculation',
      score: calculation,
      description: 'Powered by win streaks, Brilliancy sacrifices (!!), and deep forcing lines.',
    },
  ];

  const sum = axes.reduce((acc, a) => acc + a.score, 0);
  const overallScore = Math.round((sum / axes.length) * 100) / 100;

  return {
    overallScore,
    axes,
    rankTitle: getRankTitle(overallScore),
  };
}
