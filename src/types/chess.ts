export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceStyleId = 'staunton' | 'bauhaus' | 'imperial';
export type GameMode =
  | 'ranked'
  | 'casual'
  | 'teaching'
  | 'openinglab'
  | 'passplay'
  | 'gauntlet'
  | 'fog'
  | 'blindfold'
  | 'bounty'
  | 'timemachine'
  | 'koth'
  | 'threecheck'
  | 'asymmetric'
  | 'shadowclone'
  | 'endgameboss'
  | 'cup'
  | 'ladder';

export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Pro';
export type LuxuryFinishId = 'obsidian' | 'titanium' | 'quartz' | 'chrome';
export type GhostOverlayMode = 'off' | 'peak' | 'tal' | 'capablanca';
export type BlindfoldStage = 'normal' | 'dots' | 'hidden';

export interface PremoveSpec {
  from: string;
  to: string;
}

export interface MoveStamp {
  square: string;
  badge: '!!' | '!' | '?!' | '?' | '??';
  label: string;
}

export interface GoldenRouteStep {
  from: string;
  to: string;
  stepNumber: number;
  san: string;
  isPrimary: boolean;
}

export interface WinProbability {
  winPct: number;
  drawPct: number;
  lossPct: number;
  canWin: boolean;
  verdict: string;
  evalCp: number;
}

export interface OpeningGuideStep {
  san: string;
  from: string;
  to: string;
  title: string;
  tip: string;
}

export interface OpeningGuideLine {
  id: string;
  name: string;
  shortName: string;
  family: 'Classical' | 'Gambit' | 'Solid' | 'Sharp' | 'Hypermodern';
  playerColor: PieceColor;
  tagline: string;
  description: string;
  steps: OpeningGuideStep[];
}

export type GauntletPerkId =
  | 'undo_shield'
  | 'twin_knight'
  | 'rank7_ascension'
  | 'tempo_surge'
  | 'iron_king';

export interface GauntletPerk {
  id: GauntletPerkId;
  name: string;
  description: string;
}

export interface GauntletState {
  active: boolean;
  stage: number; // 1..5
  totalStages: number;
  perks: GauntletPerkId[];
  opponentIds: string[];
}

export type MedalId =
  | 'giant_slayer'
  | 'comeback_king'
  | 'flawless'
  | 'iron_clock'
  | 'streak_5'
  | 'cup_champion'
  | 'opening_sage'
  | 'blunder_hunter';

export interface OpeningMasteryEntry {
  stars: number; // 0..3
  completedBook: boolean;
  wins: number;
  bestAccuracy: number;
}

export interface KnockoutCupState {
  active: boolean;
  round: 1 | 2 | 3; // 1 = QF, 2 = SF, 3 = Final
  opponentIds: string[];
  bracketNames: string[];
  defeatedCount: number;
}

export interface TimeControl {
  id: string;
  label: string;
  category: 'Bullet' | 'Blitz' | 'Rapid' | 'Classical' | 'Untimed';
  minutes: number;
  increment: number;
}

export interface BotOpponent {
  id: string;
  name: string;
  title: string;
  elo: number;
  style: string;
  description: string;
  skillTier: SkillLevel;
  depth: number;
  blunderRate: number;
  bookDepth: number;
}

export interface HintInfo {
  from: string;
  to: string;
  san: string;
  evalCp: number;
  reason: string;
}

export type MoveQuality = 'Best' | 'Great' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Blunder' | 'Book';

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalAfterCp: number;
  bestMoveSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  quality: MoveQuality;
  comment: string;
  isBrilliancy?: boolean;
}

export interface BrilliancyRecord {
  id: string;
  dateIso: string;
  san: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  opponentName: string;
  title: string;
  description: string;
  playerColor: PieceColor;
}

export interface BotRivalry {
  wins: number;
  losses: number;
  draws: number;
  consecutiveLosses: number;
}

export interface DailyCheckupRecord {
  dateKey: string;
  puzzleId: string;
  score: number; // 0.00 - 10.00
  solved: boolean;
  elapsedSec: number;
}

export interface MatchRecord {
  id: string;
  dateIso: string;
  mode: GameMode;
  playerColor: PieceColor;
  opponentName: string;
  opponentElo: number;
  result: 'win' | 'loss' | 'draw';
  resultReason: string;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  timeControlLabel: string;
  movesCount: number;
  accuracy: number;
  pgn: string;
  analysis?: AnalyzedMove[];
}

export interface SavedGameRecord {
  id: string;
  savedAtIso: string;
  title: string;
  mode: GameMode;
  fen: string;
  pgn: string;
  playerColor: PieceColor;
  opponent: BotOpponent;
  timeControl: TimeControl;
  whiteTime: number;
  blackTime: number;
  movesCount: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  openingId?: string;
  gauntletState?: GauntletState;
  threeChecks?: { w: number; b: number };
  bountySquare?: string | null;
  bountyClaimed?: boolean;
  initialFen?: string;
}

export interface PlayerStats {
  elo: number;
  peakElo: number;
  eloHistory: { game: number; elo: number }[];
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  currentStreak: number;
  bestStreak: number;
  averageAccuracy: number;
  puzzleElo: number;
  puzzlesSolved: number;
  puzzleStreak: number;
  completedLessons: string[];
  completedMasterclasses?: string[];
  completedTraps?: string[];
  completedEndgameBosses?: string[];
  visualizationSolved?: number;
  activityDays?: string[]; // YYYY-MM-DD dates with completed activity
  rushBestScore?: number;
  survivalBestScore?: number;
  gauntletBestStage?: number;
  gauntletWins?: number;
  beat2000Bot?: boolean;
  brilliancies?: BrilliancyRecord[];
  botRivalries?: Record<string, BotRivalry>;
  dailyHistory?: DailyCheckupRecord[];
  peakAxes?: Record<string, number>;
  yesterdaySnapshotDate?: string;
  yesterdayAxes?: Record<string, number>;
  cupWins?: number;
  bulletLadderBest?: number;
  medals?: MedalId[];
  openingMastery?: Record<string, OpeningMasteryEntry>;
  clearedBlunderKeys?: string[];
}

export interface AppSettings {
  pieceStyle: PieceStyleId;
  luxuryFinish: LuxuryFinishId;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  teachingEnabled: boolean;
  showCoordinates: boolean;
  autoQueen: boolean;
  xrayEnabled?: boolean;
}

export interface XRayAnalysis {
  hangingOwn: string[];
  hangingEnemy: string[];
  contested: string[];
}

export interface ChessDNAProfile {
  archetype: string;
  tagline: string;
  legendName: string;
  legendEra: string;
  legendSimilarity: number;
  legendTrait: string;
  aggression: number; // 0..100
  tacticalSharpness: number; // 0..100
  endgameGrit: number; // 0..100
  favoritePiece: PieceType;
  favoritePieceLabel: string;
  shadowBot: BotOpponent;
}

export interface AsymmetricPreset {
  id: string;
  title: string;
  subtitle: string;
  fen: string;
  playerColor: PieceColor;
  description: string;
}

export interface TrapStep {
  instruction: string;
  expectedMoveSan: string;
  autoReplySan?: string;
  highlightSquares?: string[];
  note: string;
}

export interface TrapScenario {
  id: string;
  title: string;
  opening: string;
  side: PieceColor;
  difficulty: SkillLevel;
  summary: string;
  initialFen: string;
  steps: TrapStep[];
}

export interface VisualizationDrill {
  id: string;
  title: string;
  level: SkillLevel;
  fen: string;
  prompt: string;
  imaginedSequence: string;
  targetSquare: string;
  explanation: string;
}

export interface EndgameBossTrial {
  id: string;
  title: string;
  subtitle: string;
  level: SkillLevel;
  fen: string;
  playerColor: PieceColor;
  goal: 'win' | 'hold';
  parMoves: number;
  opponentName: string;
  opponentElo: number;
  briefing: string;
}

export interface PuzzleItem {
  id: string;
  title: string;
  rating: number;
  level: SkillLevel;
  theme: string;
  axisTag?: 'openings' | 'tactics' | 'precision' | 'endgame' | 'defense' | 'calculation';
  fen: string;
  solutionSan: string[];
  explanation: string;
  hintText: string;
}

export interface TrainingStep {
  instruction: string;
  expectedMoveSan?: string;
  autoReplySan?: string;
  highlightSquares?: string[];
  conceptNote: string;
}

export interface TrainingLesson {
  id: string;
  moduleId: string;
  title: string;
  level: SkillLevel;
  summary: string;
  initialFen: string;
  playerColor: PieceColor;
  steps: TrainingStep[];
}

export interface TrainingModule {
  id: string;
  title: string;
  subtitle: string;
  level: SkillLevel;
  lessons: TrainingLesson[];
}

export interface GrandmasterMoveNote {
  san: string;
  tag?: 'Opening' | 'Critical Move' | 'Brilliancy' | 'Endgame' | 'Theory';
  comment: string;
}

export interface GrandmasterStudy {
  id: string;
  title: string;
  players: string;
  event: string;
  opening: string;
  category: 'Opening Mastery' | 'Critical Moves' | 'Endgame Art';
  summary: string;
  perspective: PieceColor;
  moves: GrandmasterMoveNote[];
}

export interface TimeMachineScenario {
  id: string;
  title: string;
  subtitle: string;
  fen: string;
  playerColor: PieceColor;
  opponentName: string;
  opponentElo: number;
  briefing: string;
}

export interface BrainAxisScore {
  key: string;
  label: string;
  score: number; // 0.0 - 10.0 decimal
  description: string;
}

export interface BrainProfile {
  overallScore: number; // e.g., 5.84
  axes: BrainAxisScore[];
  rankTitle: string;
}
