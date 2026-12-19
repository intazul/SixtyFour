import { AppSettings, MatchRecord, PlayerStats, SavedGameRecord } from '../types/chess';

const STATS_KEY = 'obsidian_chess_stats_v1';
const SETTINGS_KEY = 'obsidian_chess_settings_v1';
const MATCHES_KEY = 'obsidian_chess_matches_v1';
const SAVED_GAMES_KEY = 'obsidian_chess_saved_games_v1';

export function getLocalDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLast7DayKeys(): { key: string; shortLabel: string }[] {
  const out: { key: string; shortLabel: string }[] = [];
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - offset);
    out.push({
      key: getLocalDateKey(dt),
      shortLabel: letters[dt.getDay()],
    });
  }
  return out;
}

export function computeDailyStreak(activityDays: string[] = []): number {
  const set = new Set(activityDays);
  const today = new Date();
  let streak = 0;
  for (let offset = 0; offset < 365; offset++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - offset);
    const key = getLocalDateKey(dt);
    if (set.has(key)) {
      streak++;
    } else if (offset === 0) {
      // Allow streak to continue if user hasn't played yet today, check yesterday
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export function appendActivityDay(activityDays: string[] = []): string[] {
  const key = getLocalDateKey();
  if (activityDays.includes(key)) return activityDays;
  return [...activityDays.slice(-60), key];
}

export const DEFAULT_STATS: PlayerStats = {
  elo: 1000,
  peakElo: 1000,
  eloHistory: [{ game: 0, elo: 1000 }],
  gamesPlayed: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  currentStreak: 0,
  bestStreak: 0,
  averageAccuracy: 0,
  puzzleElo: 950,
  puzzlesSolved: 0,
  puzzleStreak: 0,
  completedLessons: [],
  completedMasterclasses: [],
  completedTraps: [],
  completedEndgameBosses: [],
  visualizationSolved: 0,
  activityDays: [],
  rushBestScore: 0,
  survivalBestScore: 0,
  gauntletBestStage: 0,
  gauntletWins: 0,
  cupWins: 0,
  bulletLadderBest: 0,
  medals: [],
  openingMastery: {},
  clearedBlunderKeys: [],
  beat2000Bot: false,
  brilliancies: [],
  botRivalries: {},
  dailyHistory: [],
  peakAxes: {},
  yesterdayAxes: {},
};

export const DEFAULT_SETTINGS: AppSettings = {
  pieceStyle: 'staunton',
  luxuryFinish: 'obsidian',
  hapticsEnabled: true,
  soundEnabled: true,
  teachingEnabled: true,
  showCoordinates: true,
  autoQueen: false,
  xrayEnabled: false,
};

export function loadStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveStats(stats: PlayerStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Storage quota guard
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage quota guard
  }
}

export function loadMatches(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(MATCHES_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveMatches(matches: MatchRecord[]): void {
  try {
    localStorage.setItem(MATCHES_KEY, JSON.stringify(matches.slice(0, 40)));
  } catch {
    // Storage quota guard
  }
}

export function loadSavedGames(): SavedGameRecord[] {
  try {
    const raw = localStorage.getItem(SAVED_GAMES_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveSavedGames(games: SavedGameRecord[]): void {
  try {
    localStorage.setItem(SAVED_GAMES_KEY, JSON.stringify(games.slice(0, 20)));
  } catch {
    // Storage quota guard
  }
}

export function calculateEloDelta(
  playerElo: number,
  opponentElo: number,
  score: 1 | 0.5 | 0,
  gamesPlayed: number
): number {
  const kFactor = gamesPlayed < 15 ? 36 : playerElo < 2000 ? 24 : 16;
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  return Math.round(kFactor * (score - expected));
}

export function resetAllOfflineData(): {
  stats: PlayerStats;
  matches: MatchRecord[];
  savedGames: SavedGameRecord[];
} {
  saveStats(DEFAULT_STATS);
  saveMatches([]);
  saveSavedGames([]);
  return { stats: DEFAULT_STATS, matches: [], savedGames: [] };
}
