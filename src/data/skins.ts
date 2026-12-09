import { GauntletPerk, LuxuryFinishId, PlayerStats } from '../types/chess';

export interface LuxuryFinishSpec {
  id: LuxuryFinishId;
  name: string;
  subtitle: string;
  requirementLabel: string;
  isUnlocked: (stats: PlayerStats) => boolean;
  progressText: (stats: PlayerStats) => string;
  // 2D square & piece styling hints
  boardLightHex: [string, string];
  boardDarkHex: [string, string];
  whitePieceStops: [string, string, string];
  blackPieceStops: [string, string, string];
  // 3D material modifiers
  whiteColor3D: string;
  blackColor3D: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export const LUXURY_FINISHES: LuxuryFinishSpec[] = [
  {
    id: 'obsidian',
    name: 'Nero & Carrara',
    subtitle: 'Signature jet-black marble and luminous platinum stone',
    requirementLabel: 'Unlocked by default',
    isUnlocked: () => true,
    progressText: () => 'Unlocked',
    boardLightHex: ['#FFFFFF', '#F1F1F5'],
    boardDarkHex: ['#0C0C10', '#020203'],
    whitePieceStops: ['#FFFFFF', '#E6E6EB', '#BCBCC4'],
    blackPieceStops: ['#383842', '#101014', '#000000'],
    whiteColor3D: '#F5F5F8',
    blackColor3D: '#0B0B0E',
    metalness: 0.86,
    roughness: 0.24,
    clearcoat: 0.48,
  },
  {
    id: 'titanium',
    name: 'Brushed Titanium',
    subtitle: 'Satin-milled aerospace alloy with precision matte contrast',
    requirementLabel: 'Reach 1150 ELO or win 5 matches',
    isUnlocked: (s) => s.peakElo >= 1150 || s.wins >= 5,
    progressText: (s) => `${Math.max(s.peakElo, 0)}/1150 ELO · ${s.wins}/5 Wins`,
    boardLightHex: ['#F8F9FB', '#E3E5EA'],
    boardDarkHex: ['#1A1C22', '#090A0D'],
    whitePieceStops: ['#FFFFFF', '#D9DDE4', '#A4AAB6'],
    blackPieceStops: ['#474B56', '#1E2026', '#0A0B0E'],
    whiteColor3D: '#E8ECF2',
    blackColor3D: '#1D1F26',
    metalness: 0.92,
    roughness: 0.3,
    clearcoat: 0.25,
  },
  {
    id: 'quartz',
    name: 'Frosted Quartz',
    subtitle: 'Alabaster translucent-look crystal against deep slate',
    requirementLabel: 'Solve 12 puzzles or score 5+ in Rush',
    isUnlocked: (s) => s.puzzlesSolved >= 12 || (s.rushBestScore ?? 0) >= 5,
    progressText: (s) => `${s.puzzlesSolved}/12 Puzzles · Best Rush ${s.rushBestScore ?? 0}/5`,
    boardLightHex: ['#FFFFFF', '#ECEEF4'],
    boardDarkHex: ['#14161D', '#050608'],
    whitePieceStops: ['#FFFFFF', '#F3F5FA', '#CFD4E0'],
    blackPieceStops: ['#313440', '#121319', '#030305'],
    whiteColor3D: '#FAFAFF',
    blackColor3D: '#101218',
    metalness: 0.68,
    roughness: 0.14,
    clearcoat: 0.9,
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
    boardLightHex: ['#FFFFFF', '#E9EAEE'],
    boardDarkHex: ['#070709', '#000000'],
    whitePieceStops: ['#FFFFFF', '#F0F1F4', '#9A9CA6'],
    blackPieceStops: ['#5A5B64', '#08080A', '#000000'],
    whiteColor3D: '#FFFFFF',
    blackColor3D: '#050507',
    metalness: 0.98,
    roughness: 0.08,
    clearcoat: 0.95,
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
