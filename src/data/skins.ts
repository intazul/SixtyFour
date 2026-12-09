import { GauntletPerk, LuxuryFinishId, PlayerStats } from '../types/chess';

export interface LuxuryFinishSpec {
  id: LuxuryFinishId;
  name: string;
  subtitle: string;
  requirementLabel: string;
  isUnlocked: (stats: PlayerStats) => boolean;
  progressText: (stats: PlayerStats) => string;
  // 2D board & piece styling tokens
  boardLightHex: [string, string];
  boardDarkHex: [string, string];
  lightVeinRgba: string;
  darkVeinRgba: string;
  frameGradient: string;
  inlayAccentRgba: string;
  whitePieceStops: [string, string, string];
  blackPieceStops: [string, string, string];
  whitePieceAccent: string;
  blackPieceAccent: string;
}

export const LUXURY_FINISHES: LuxuryFinishSpec[] = [
  {
    id: 'obsidian',
    name: 'Nero & Carrara',
    subtitle: 'Warm Carrara ivory marble and deep Nero obsidian stone',
    requirementLabel: 'Unlocked by default',
    isUnlocked: () => true,
    progressText: () => 'Unlocked',
    boardLightHex: ['#F3EFE6', '#E4DEC9'],
    boardDarkHex: ['#1D1E23', '#0F1014'],
    lightVeinRgba: 'rgba(92, 82, 68, 0.085)',
    darkVeinRgba: 'rgba(235, 224, 200, 0.075)',
    frameGradient: 'linear-gradient(145deg, #24211D 0%, #09090B 52%, #191715 100%)',
    inlayAccentRgba: 'rgba(206, 176, 122, 0.28)',
    whitePieceStops: ['#FFFDF9', '#EAE2D2', '#BEB29B'],
    blackPieceStops: ['#47464A', '#1E1E22', '#0B0B0E'],
    whitePieceAccent: '#DFD2B8',
    blackPieceAccent: '#726C64',
  },
  {
    id: 'titanium',
    name: 'Brushed Titanium',
    subtitle: 'Satin-milled aerospace alloy with cool graphite stone',
    requirementLabel: 'Reach 1150 ELO or win 5 matches',
    isUnlocked: (s) => s.peakElo >= 1150 || s.wins >= 5,
    progressText: (s) => `${Math.max(s.peakElo, 0)}/1150 ELO · ${s.wins}/5 Wins`,
    boardLightHex: ['#EAEFF5', '#D6DEE8'],
    boardDarkHex: ['#21262F', '#11141B'],
    lightVeinRgba: 'rgba(42, 54, 72, 0.08)',
    darkVeinRgba: 'rgba(200, 214, 232, 0.08)',
    frameGradient: 'linear-gradient(145deg, #252A34 0%, #0A0C10 52%, #1B2028 100%)',
    inlayAccentRgba: 'rgba(164, 184, 210, 0.26)',
    whitePieceStops: ['#F9FBFF', '#D8E0EA', '#A3AEBE'],
    blackPieceStops: ['#555D6B', '#272C35', '#101318'],
    whitePieceAccent: '#C8D2E0',
    blackPieceAccent: '#7C889B',
  },
  {
    id: 'quartz',
    name: 'Frosted Quartz',
    subtitle: 'Alabaster translucent crystal against midnight slate',
    requirementLabel: 'Solve 12 puzzles or score 5+ in Rush',
    isUnlocked: (s) => s.puzzlesSolved >= 12 || (s.rushBestScore ?? 0) >= 5,
    progressText: (s) => `${s.puzzlesSolved}/12 Puzzles · Best Rush ${s.rushBestScore ?? 0}/5`,
    boardLightHex: ['#F2F5FC', '#E1E6F4'],
    boardDarkHex: ['#1A1E2B', '#0D1018'],
    lightVeinRgba: 'rgba(62, 74, 112, 0.075)',
    darkVeinRgba: 'rgba(210, 222, 250, 0.08)',
    frameGradient: 'linear-gradient(145deg, #202433 0%, #08090E 52%, #171A26 100%)',
    inlayAccentRgba: 'rgba(184, 198, 234, 0.28)',
    whitePieceStops: ['#FFFFFF', '#E9EEF9', '#C0CBE0'],
    blackPieceStops: ['#474D61', '#1D212D', '#0B0D14'],
    whitePieceAccent: '#D8E1F4',
    blackPieceAccent: '#7B84A0',
  },
  {
    id: 'chrome',
    name: 'Liquid Mirror Chrome',
    subtitle: 'Mirror-polished obsidian and liquid silver studio finish',
    requirementLabel: 'Beat a 2000+ ELO master or conquer Gauntlet',
    isUnlocked: (s) => Boolean(s.beat2000Bot) || (s.gauntletWins ?? 0) >= 1,
    progressText: (s) =>
      s.beat2000Bot || (s.gauntletWins ?? 0) >= 1
        ? 'Unlocked'
        : `Gauntlet Wins: ${s.gauntletWins ?? 0}/1`,
    boardLightHex: ['#F4F4F6', '#E0E1E6'],
    boardDarkHex: ['#16171B', '#08090B'],
    lightVeinRgba: 'rgba(20, 20, 28, 0.08)',
    darkVeinRgba: 'rgba(255, 255, 255, 0.085)',
    frameGradient: 'linear-gradient(145deg, #2A2B32 0%, #070709 52%, #1D1E24 100%)',
    inlayAccentRgba: 'rgba(218, 220, 228, 0.28)',
    whitePieceStops: ['#FFFFFF', '#ECEEF2', '#A8ABB6'],
    blackPieceStops: ['#5A5D68', '#1F2026', '#09090C'],
    whitePieceAccent: '#D7D9E0',
    blackPieceAccent: '#8F93A0',
  },
];

export function getFinishSpec(id: LuxuryFinishId): LuxuryFinishSpec {
  return LUXURY_FINISHES.find((f) => f.id === id) ?? LUXURY_FINISHES[0];
}

export const GAUNTLET_PERKS: GauntletPerk[] = [
  {
    id: 'undo_shield',
    name: 'Undo Shield',
    description: 'Grants 1 unpenalized tactical takeback during each Gauntlet stage.',
  },
  {
    id: 'twin_knight',
    name: 'Twin Knight Leap',
    description: 'Once per match, move a Knight and immediately take one extra move.',
  },
  {
    id: 'rank7_ascension',
    name: 'Rank-7 Ascension',
    description: 'Once per match, crown any of your pawns standing on the 7th rank directly into a Queen.',
  },
  {
    id: 'tempo_surge',
    name: 'Tempo Surge',
    description: 'Begin every stage with +45 seconds on your clock and sharper move hints.',
  },
  {
    id: 'iron_king',
    name: 'Iron King Reserve',
    description: 'Automatically restores +25 seconds once per match if your clock drops below 3 seconds.',
  },
];
