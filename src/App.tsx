import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Move, PieceSymbol, Square } from 'chess.js';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  BarChart3,
  Settings,
  Swords,
  BookOpen,
  Undo2,
  Lightbulb,
  Flag,
  Sparkles,
  Calendar,
  Flame,
  Shield,
  Crown,
  Eye,
  RotateCcw,
  ChevronRight,
  Compass,
  Bookmark,
  Play,
  Star,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  AnalyzedMove,
  AppSettings,
  BlindfoldStage,
  BotOpponent,
  BrilliancyRecord,
  DailyCheckupRecord,
  EndgameBossTrial,
  GameMode,
  GauntletPerk,
  GauntletState,
  GoldenRouteStep,
  HintInfo,
  KnockoutCupState,
  MatchRecord,
  MoveStamp,
  PieceColor,
  PieceType,
  PlayerStats,
  PremoveSpec,
  SavedGameRecord,
  TimeControl,
  WinProbability,
} from './types/chess';
import { BOT_OPPONENTS, TIME_CONTROLS, matchOpponentByElo } from './data/opponents';
import {
  OPENING_GUIDE_LINES,
  doesHistoryMatchOpeningPrefix,
  getOpeningById,
} from './data/openings';
import { getDailyPuzzle } from './data/puzzles';
import { GAUNTLET_PERKS } from './data/skins';
import {
  chooseBotMove,
  computeWinProbability,
  computeXRayThreats,
  detectOpeningName,
  evaluateBoard,
  explainMove,
  formatEvalLabel,
  getComputerHint,
  getFogVisibleSquares,
  pickBountySquare,
} from './engine/chessAI';
import {
  appendActivityDay,
  calculateEloDelta,
  computeDailyStreak,
  getLocalDateKey,
  loadMatches,
  loadSavedGames,
  loadSettings,
  loadStats,
  resetAllOfflineData,
  saveMatches,
  saveSavedGames,
  saveSettings,
  saveStats,
} from './utils/storage';
import { computeBrainProfile } from './utils/brainScore';
import { analyzePlayerWeaknesses } from './utils/weaknessAnalysis';
import { computeChessDNA } from './utils/chessDNA';
import { triggerHaptic } from './utils/haptics';
import {
  buildKnockoutCup,
  computeNextRankProgress,
  evaluateMatchMedals,
  extractBlunderDeck,
  getFinishThemePalette,
} from './utils/progression';
import { HexagonRadar } from './components/HexagonRadar';
import { Board2D } from './components/Board2D';
import { MatchmakingModal } from './components/MatchmakingModal';
import { AnalysisView } from './components/AnalysisView';
import { LearnInitialFocus, LearnView } from './components/LearnView';
import { StatsView } from './components/StatsView';
import { StylesSheet } from './components/StylesSheet';
import { CareerPassportModal } from './components/CareerPassportModal';

type AppView = 'dashboard' | 'arena' | 'play' | 'learn' | 'stats' | 'settings';

const PIECE_MAT_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_UNICODE: Record<PieceType, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  k: '♚',
};

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getCapturedSummary(fen: string): {
  whiteCaptured: PieceType[];
  blackCaptured: PieceType[];
  materialDiffWhite: number;
} {
  const initial: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const countW: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const countB: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  const c = new Chess(fen);
  const board = c.board();
  let matW = 0;
  let matB = 0;

  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === 'w') {
        countW[cell.type]++;
        matW += PIECE_MAT_VALUE[cell.type];
      } else {
        countB[cell.type]++;
        matB += PIECE_MAT_VALUE[cell.type];
      }
    }
  }

  const whiteCaptured: PieceType[] = [];
  const blackCaptured: PieceType[] = [];
  (['q', 'r', 'b', 'n', 'p'] as PieceType[]).forEach((t) => {
    for (let i = 0; i < Math.max(0, initial[t] - countB[t]); i++) whiteCaptured.push(t);
    for (let i = 0; i < Math.max(0, initial[t] - countW[t]); i++) blackCaptured.push(t);
  });

  return {
    whiteCaptured,
    blackCaptured,
    materialDiffWhite: matW - matB,
  };
}

function buildGauntletOpponentIds(playerElo: number): string[] {
  const sorted = [...BOT_OPPONENTS].sort((a, b) => a.elo - b.elo);
  let startIdx = sorted.findIndex((b) => b.elo >= playerElo - 120);
  if (startIdx < 0) startIdx = Math.max(0, sorted.length - 5);
  if (startIdx > sorted.length - 5) startIdx = Math.max(0, sorted.length - 5);
  return sorted.slice(startIdx, startIdx + 5).map((b) => b.id);
}

const DEFAULT_GAUNTLET: GauntletState = {
  active: false,
  stage: 1,
  totalStages: 5,
  perks: [],
  opponentIds: [],
};

export default function App() {
  const [stats, setStats] = useState<PlayerStats>(() => loadStats());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [matches, setMatches] = useState<MatchRecord[]>(() => loadMatches());
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>(() => loadSavedGames());
  const activeSavedGameIdRef = useRef<string | null>(null);

  const [view, setView] = useState<AppView>('dashboard');
  const [arenaReturnView, setArenaReturnView] = useState<'dashboard' | 'play'>('dashboard');
  const [passportOpen, setPassportOpen] = useState(false);
  const [learnFocus, setLearnFocus] = useState<LearnInitialFocus | null>(null);
  const [analyzingState, setAnalyzingState] = useState<{
    match: MatchRecord;
    initialPly?: number;
  } | null>(null);

  const finishPalette = useMemo(
    () => getFinishThemePalette(settings.luxuryFinish),
    [settings.luxuryFinish]
  );
  const blunderDeck = useMemo(() => extractBlunderDeck(matches), [matches]);

  const brainProfile = useMemo(() => computeBrainProfile(stats, matches), [stats, matches]);
  const weaknessReport = useMemo(
    () => analyzePlayerWeaknesses(matches, brainProfile),
    [matches, brainProfile]
  );
  const chessDNA = useMemo(
    () => computeChessDNA(stats, brainProfile, weaknessReport, matches),
    [stats, brainProfile, weaknessReport, matches]
  );

  // Keep peakAxes synced for the Peak Ghost Overlay
  useEffect(() => {
    const existing = stats.peakAxes ?? {};
    let changed = false;
    const nextPeak: Record<string, number> = { ...existing };
    for (const ax of brainProfile.axes) {
      if ((nextPeak[ax.key] ?? 0) < ax.score) {
        nextPeak[ax.key] = ax.score;
        changed = true;
      }
    }
    if (changed) {
      setStats((prev) => {
        const updated = { ...prev, peakAxes: nextPeak };
        saveStats(updated);
        return updated;
      });
    }
  }, [brainProfile.axes, stats.peakAxes]);

  // Active Game State
  const chessRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState<string>(chessRef.current.fen());
  const [gameMode, setGameMode] = useState<GameMode>('ranked');
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [opponent, setOpponent] = useState<BotOpponent>(() => matchOpponentByElo(loadStats().elo));
  const [timeControl, setTimeControl] = useState<TimeControl>(TIME_CONTROLS[4]);
  const [whiteTime, setWhiteTime] = useState<number>(300);
  const [blackTime, setBlackTime] = useState<number>(300);
  const [plyCounter, setPlyCounter] = useState<number>(0);

  // Special Mode States
  const [bountySquare, setBountySquare] = useState<string | null>(null);
  const [bountyClaimed, setBountyClaimed] = useState<boolean>(false);
  const bountySquareRef = useRef<string | null>(null);
  const bountyClaimedRef = useRef<boolean>(false);

  const [threeChecks, setThreeChecks] = useState<{ w: number; b: number }>({ w: 0, b: 0 });
  const threeChecksRef = useRef<{ w: number; b: number }>({ w: 0, b: 0 });
  const endgameBossRef = useRef<{ id: string; goal: 'win' | 'hold' } | null>(null);
  const lastCustomInitialFenRef = useRef<string | undefined>(undefined);

  const [gauntletState, setGauntletState] = useState<GauntletState>(DEFAULT_GAUNTLET);
  const [gauntletDraftOptions, setGauntletDraftOptions] = useState<GauntletPerk[] | null>(null);
  const [cupState, setCupState] = useState<KnockoutCupState>({
    active: false,
    round: 1,
    opponentIds: [],
    bracketNames: [],
    defeatedCount: 0,
  });
  const [ladderWins, setLadderWins] = useState<number>(0);
  const [evalHistory, setEvalHistory] = useState<number[]>([20]);
  const minWinPctSeenRef = useRef<number>(50);
  const openingCompletedThisMatchRef = useRef<boolean>(false);
  const lastTickSecRef = useRef<number>(-1);
  const [perkUsage, setPerkUsage] = useState({
    undoShieldUsed: false,
    twinKnightUsed: false,
    rank7Used: false,
    ironKingUsed: false,
  });
  const [twinKnightArmed, setTwinKnightArmed] = useState(false);

  const [lastMove, setLastMove] = useState<{
    from: string;
    to: string;
    captured?: PieceType;
    capturedColor?: PieceColor;
  } | null>(null);
  const [hint, setHint] = useState<HintInfo | null>(null);
  const [coachNote, setCoachNote] = useState<string>(
    'Your move. Control the center and develop smoothly.'
  );
  const [evalCp, setEvalCp] = useState<number>(20);
  const [botThinking, setBotThinking] = useState(false);
  const [flashBanner, setFlashBanner] = useState<string | null>(null);
  const [premove, setPremove] = useState<PremoveSpec | null>(null);
  const premoveRef = useRef<PremoveSpec | null>(null);
  const [moveStamp, setMoveStamp] = useState<MoveStamp | null>(null);
  const moveStampTimerRef = useRef<number | null>(null);
  const [shakeTrigger, setShakeTrigger] = useState<number>(0);
  const [openingName, setOpeningName] = useState<string | null>(null);

  // Opening Guide (Learning-Only) State
  const [activeOpeningId, setActiveOpeningId] = useState<string>(OPENING_GUIDE_LINES[0].id);
  const activeOpeningIdRef = useRef<string>(OPENING_GUIDE_LINES[0].id);
  const [openingDeviated, setOpeningDeviated] = useState<boolean>(false);
  const openingDeviatedRef = useRef<boolean>(false);
  const [openingBookCompleted, setOpeningBookCompleted] = useState<boolean>(false);
  const [openingWinProb, setOpeningWinProb] = useState<WinProbability>(() =>
    computeWinProbability(20, 'w')
  );
  const [openingRecoveryMove, setOpeningRecoveryMove] = useState<{
    from: string;
    to: string;
    san: string;
  } | null>(null);
  const [openingEvalLoading, setOpeningEvalLoading] = useState<boolean>(false);

  const [gameResult, setGameResult] = useState<{
    result: 'win' | 'loss' | 'draw';
    reason: string;
    eloDelta: number;
    record: MatchRecord;
    analysisPending?: boolean;
  } | null>(null);

  const botTimeoutRef = useRef<number | null>(null);
  const botWorkerRef = useRef<Worker | null>(null);
  const workerReqIdRef = useRef<number>(0);
  const gameIdRef = useRef<number>(1);
  const playerMovesRef = useRef<number>(0);
  const handlePlayerMoveRef = useRef<((from: string, to: string, promotion?: PieceType) => boolean) | null>(null);

  const getBotWorker = useCallback((): Worker | null => {
    if (typeof Worker === 'undefined') return null;
    if (!botWorkerRef.current) {
      try {
        botWorkerRef.current = new Worker(new URL('./engine/botWorker.ts', import.meta.url), {
          type: 'module',
        });
      } catch {
        return null;
      }
    }
    return botWorkerRef.current;
  }, []);

  const requestOpeningEval = useCallback(
    (fenSnap: string, pColor: PieceColor, currentGameId: number) => {
      try {
        const quickCp = evaluateBoard(new Chess(fenSnap));
        setOpeningWinProb(computeWinProbability(quickCp, pColor));
      } catch {
        // Ignore parse issues
      }

      const worker = getBotWorker();
      if (!worker) {
        setOpeningEvalLoading(false);
        return;
      }

      setOpeningRecoveryMove(null);
      setOpeningEvalLoading(true);
      const reqId = ++workerReqIdRef.current;

      const handleMessage = (
        ev: MessageEvent<{
          type?: string;
          requestId: number;
          bestMove?: { from: string; to: string; san: string } | null;
          evalWhiteCp?: number;
        }>
      ) => {
        if (ev.data.requestId !== reqId) return;
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        if (gameIdRef.current !== currentGameId) return;
        setOpeningEvalLoading(false);
        setOpeningWinProb(computeWinProbability(ev.data.evalWhiteCp ?? 0, pColor));
        setOpeningRecoveryMove(ev.data.bestMove ?? null);
      };

      const handleError = () => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        if (gameIdRef.current === currentGameId) {
          setOpeningEvalLoading(false);
        }
      };

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      worker.postMessage({
        type: 'evalPosition',
        requestId: reqId,
        fen: fenSnap,
      });
    },
    [getBotWorker]
  );

  const updateSettings = (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  };

  const triggerBanner = useCallback((msg: string) => {
    setFlashBanner(msg);
    window.setTimeout(() => {
      setFlashBanner((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  const finalizeGame = useCallback(
    (result: 'win' | 'loss' | 'draw', reason: string) => {
      if (botTimeoutRef.current) {
        clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      premoveRef.current = null;
      setPremove(null);
      setBotThinking(false);

      const pgn = chessRef.current.pgn();
      const plyCount = Math.max(chessRef.current.history().length, playerMovesRef.current * 2);
      const isLearningOnly = gameMode === 'openinglab';

      const countsForRating =
        !isLearningOnly &&
        plyCount >= 2 &&
        (gameMode === 'ranked' ||
          gameMode === 'blindfold' ||
          gameMode === 'bounty' ||
          gameMode === 'fog' ||
          gameMode === 'gauntlet' ||
          gameMode === 'timemachine' ||
          gameMode === 'shadowclone');

      const score: 1 | 0.5 | 0 = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
      let eloDelta = countsForRating
        ? calculateEloDelta(stats.elo, opponent.elo, score, stats.gamesPlayed)
        : 0;

      // 2× bonus for Blindfold win or Bounty Claimed win
      if (
        result === 'win' &&
        eloDelta > 0 &&
        (gameMode === 'blindfold' || (gameMode === 'bounty' && bountyClaimedRef.current))
      ) {
        eloDelta = eloDelta * 2;
      }

      // Win-Streak ELO Surge (+15% when entering match on 2+ win streak)
      if (result === 'win' && eloDelta > 0 && stats.currentStreak >= 2) {
        eloDelta = Math.max(eloDelta + 1, Math.round(eloDelta * 1.15));
      }

      const newElo = Math.max(100, stats.elo + eloDelta);
      const initialAccuracy = result === 'win' ? 88 : result === 'draw' ? 82 : 76;
      const recordId = `match-${Date.now()}`;
      const record: MatchRecord = {
        id: recordId,
        dateIso: new Date().toISOString(),
        mode: gameMode,
        playerColor,
        opponentName:
          gameMode === 'passplay'
            ? 'Local Challenger'
            : isLearningOnly
              ? `${getOpeningById(activeOpeningIdRef.current).shortName} Coach`
              : opponent.name,
        opponentElo: gameMode === 'passplay' ? stats.elo : opponent.elo,
        result,
        resultReason: reason,
        eloBefore: stats.elo,
        eloAfter: newElo,
        eloDelta,
        timeControlLabel: isLearningOnly ? 'Learning' : timeControl.label,
        movesCount: Math.ceil(plyCount / 2),
        accuracy: initialAccuracy,
        pgn,
        analysis: undefined,
      };

      const shouldRunWorkerAnalysis = Boolean(pgn && plyCount >= 2);
      setGameResult({
        result,
        reason,
        eloDelta,
        record,
        analysisPending: shouldRunWorkerAnalysis,
      });
      triggerHaptic(result === 'win' ? 'win' : 'check', settings.hapticsEnabled, settings.soundEnabled);

      // Remove completed game from Saved Games if it was resumed or saved earlier
      if (activeSavedGameIdRef.current) {
        const completedSavedId = activeSavedGameIdRef.current;
        activeSavedGameIdRef.current = null;
        setSavedGames((prev) => {
          const next = prev.filter((g) => g.id !== completedSavedId);
          saveSavedGames(next);
          return next;
        });
      }

      // Gauntlet progression
      if (gameMode === 'gauntlet' && gauntletState.active && result === 'win') {
        if (gauntletState.stage < gauntletState.totalStages) {
          const unowned = GAUNTLET_PERKS.filter((p) => !gauntletState.perks.includes(p.id));
          const pool = unowned.length >= 3 ? unowned : GAUNTLET_PERKS;
          const picks = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
          setGauntletDraftOptions(picks);
        }
      }

      if (plyCount >= 2 && !isLearningOnly) {
        setStats((prev) => {
          const nextGames = prev.gamesPlayed + 1;
          const nextStreak = result === 'win' ? prev.currentStreak + 1 : 0;
          const nextAvgAcc =
            prev.gamesPlayed === 0
              ? initialAccuracy
              : Math.round((prev.averageAccuracy * prev.gamesPlayed + initialAccuracy) / nextGames);

          const prevRivalryMap = prev.botRivalries ?? {};
          const prevBotRiv = prevRivalryMap[opponent.id] ?? {
            wins: 0,
            losses: 0,
            draws: 0,
            consecutiveLosses: 0,
          };
          const updatedBotRiv =
            gameMode === 'passplay'
              ? prevRivalryMap
              : {
                  ...prevRivalryMap,
                  [opponent.id]: {
                    wins: prevBotRiv.wins + (result === 'win' ? 1 : 0),
                    losses: prevBotRiv.losses + (result === 'loss' ? 1 : 0),
                    draws: prevBotRiv.draws + (result === 'draw' ? 1 : 0),
                    consecutiveLosses:
                      result === 'loss'
                        ? prevBotRiv.consecutiveLosses + 1
                        : result === 'win'
                          ? 0
                          : prevBotRiv.consecutiveLosses,
                  },
                };

          const nextGauntletBest =
            gameMode === 'gauntlet' && result === 'win'
              ? Math.max(prev.gauntletBestStage ?? 0, gauntletState.stage)
              : prev.gauntletBestStage ?? 0;

          const nextGauntletWins =
            gameMode === 'gauntlet' &&
            result === 'win' &&
            gauntletState.stage >= gauntletState.totalStages
              ? (prev.gauntletWins ?? 0) + 1
              : prev.gauntletWins ?? 0;

          const bossCleared =
            gameMode === 'endgameboss' &&
            endgameBossRef.current &&
            (result === 'win' || (result === 'draw' && endgameBossRef.current.goal === 'hold'))
              ? endgameBossRef.current.id
              : null;
          const prevBosses = prev.completedEndgameBosses ?? [];
          const nextBosses =
            bossCleared && !prevBosses.includes(bossCleared)
              ? [...prevBosses, bossCleared]
              : prevBosses;

          const cupConquered = gameMode === 'cup' && cupState.active && cupState.round === 3 && result === 'win';
          const nextCupWins = cupConquered ? (prev.cupWins ?? 0) + 1 : prev.cupWins ?? 0;
          const nextLadderWins =
            gameMode === 'ladder' && result === 'win' ? ladderWins + 1 : ladderWins;
          const nextBulletLadderBest =
            gameMode === 'ladder' && result === 'win'
              ? Math.max(prev.bulletLadderBest ?? 0, nextLadderWins)
              : prev.bulletLadderBest ?? 0;

          const playerTimeLeft = playerColor === 'w' ? whiteTime : blackTime;
          const newlyEarned = evaluateMatchMedals({
            stats: prev,
            result,
            opponentElo: opponent.elo,
            playerEloBefore: prev.elo,
            minWinPctSeen: minWinPctSeenRef.current,
            accuracy: initialAccuracy,
            playerTimeRemaining: playerTimeLeft,
            isTimed: timeControl.minutes > 0,
            cupConquered,
            newStreak: nextStreak,
            earnedThreeStarOpening: false,
          });
          const mergedMedals =
            newlyEarned.length > 0
              ? Array.from(new Set([...(prev.medals ?? []), ...newlyEarned]))
              : prev.medals ?? [];

          const updated: PlayerStats = {
            ...prev,
            elo: newElo,
            peakElo: Math.max(prev.peakElo, newElo),
            eloHistory: countsForRating
              ? [...prev.eloHistory, { game: prev.eloHistory.length, elo: newElo }]
              : prev.eloHistory,
            gamesPlayed: nextGames,
            wins: prev.wins + (result === 'win' ? 1 : 0),
            draws: prev.draws + (result === 'draw' ? 1 : 0),
            losses: prev.losses + (result === 'loss' ? 1 : 0),
            currentStreak: nextStreak,
            bestStreak: Math.max(prev.bestStreak, nextStreak),
            averageAccuracy: nextAvgAcc,
            activityDays: appendActivityDay(prev.activityDays),
            botRivalries: updatedBotRiv,
            beat2000Bot:
              Boolean(prev.beat2000Bot) ||
              (result === 'win' && gameMode !== 'passplay' && opponent.elo >= 2000),
            gauntletBestStage: nextGauntletBest,
            gauntletWins: nextGauntletWins,
            cupWins: nextCupWins,
            bulletLadderBest: nextBulletLadderBest,
            medals: mergedMedals,
            completedEndgameBosses: nextBosses,
          };
          saveStats(updated);
          return updated;
        });

        if (gameMode === 'ladder' && result === 'win') {
          setLadderWins((n) => n + 1);
        }

        setMatches((prev) => {
          const updated = [record, ...prev];
          saveMatches(updated);
          return updated;
        });
      } else if (plyCount >= 2 && isLearningOnly) {
        // Track Opening Mastery Stars (1★ book completed, 2★ won, 3★ won with 85%+ accuracy or pure book)
        const opId = activeOpeningIdRef.current;
        const completedBook = openingCompletedThisMatchRef.current;
        const starsEarned =
          result === 'win' && completedBook
            ? initialAccuracy >= 85 || !openingDeviatedRef.current
              ? 3
              : 2
            : result === 'win' || completedBook
              ? 1
              : 0;
        setStats((prev) => {
          const prevMap = prev.openingMastery ?? {};
          const cur = prevMap[opId] ?? {
            stars: 0,
            completedBook: false,
            wins: 0,
            bestAccuracy: 0,
          };
          const nextStars = Math.max(cur.stars, starsEarned);
          const nextMap = {
            ...prevMap,
            [opId]: {
              stars: nextStars,
              completedBook: cur.completedBook || completedBook,
              wins: cur.wins + (result === 'win' ? 1 : 0),
              bestAccuracy: Math.max(cur.bestAccuracy, initialAccuracy),
            },
          };
          const earnedSage = nextStars >= 3 && !(prev.medals ?? []).includes('opening_sage');
          const updated: PlayerStats = {
            ...prev,
            activityDays: appendActivityDay(prev.activityDays),
            openingMastery: nextMap,
            medals: earnedSage ? [...(prev.medals ?? []), 'opening_sage'] : prev.medals ?? [],
          };
          saveStats(updated);
          return updated;
        });
      }

      // Run full post-game move analysis strictly off the main thread so Victory opens at 60fps
      if (shouldRunWorkerAnalysis) {
        const worker = getBotWorker();
        if (worker) {
          const reqId = ++workerReqIdRef.current;
          const handleAnalysisMessage = (
            ev: MessageEvent<{
              type?: string;
              requestId: number;
              moves?: AnalyzedMove[];
              playerAccuracy?: number;
            }>
          ) => {
            if (ev.data.requestId !== reqId) return;
            worker.removeEventListener('message', handleAnalysisMessage);
            worker.removeEventListener('error', handleAnalysisError);

            const analyzedMoves = ev.data.moves ?? [];
            const exactAccuracy = ev.data.playerAccuracy ?? initialAccuracy;
            const enrichedRecord: MatchRecord = {
              ...record,
              accuracy: exactAccuracy,
              analysis: analyzedMoves,
            };

            setGameResult((cur) =>
              cur && cur.record.id === recordId
                ? { ...cur, record: enrichedRecord, analysisPending: false }
                : cur
            );
            setAnalyzingState((cur) =>
              cur && cur.match.id === recordId ? { ...cur, match: enrichedRecord } : cur
            );

            if (!isLearningOnly) {
              setMatches((prev) => {
                const updated = prev.map((m) => (m.id === recordId ? enrichedRecord : m));
                saveMatches(updated);
                return updated;
              });
              setStats((prev) => {
                if (prev.gamesPlayed <= 0) return prev;
                const correctedAvg = Math.max(
                  1,
                  Math.min(
                    100,
                    Math.round(
                      (prev.averageAccuracy * prev.gamesPlayed - initialAccuracy + exactAccuracy) /
                        prev.gamesPlayed
                    )
                  )
                );
                const updated = { ...prev, averageAccuracy: correctedAvg };
                saveStats(updated);
                return updated;
              });
            }
          };

          const handleAnalysisError = () => {
            worker.removeEventListener('message', handleAnalysisMessage);
            worker.removeEventListener('error', handleAnalysisError);
            setGameResult((cur) =>
              cur && cur.record.id === recordId ? { ...cur, analysisPending: false } : cur
            );
          };

          worker.addEventListener('message', handleAnalysisMessage);
          worker.addEventListener('error', handleAnalysisError);
          worker.postMessage({
            type: 'analyzeGame',
            requestId: reqId,
            pgn,
            playerColor,
          });
        } else {
          setGameResult((cur) =>
            cur && cur.record.id === recordId ? { ...cur, analysisPending: false } : cur
          );
        }
      }
    },
    [
      blackTime,
      cupState.active,
      cupState.round,
      gameMode,
      gauntletState.active,
      gauntletState.perks,
      gauntletState.stage,
      gauntletState.totalStages,
      getBotWorker,
      ladderWins,
      opponent,
      playerColor,
      settings.hapticsEnabled,
      settings.soundEnabled,
      stats.currentStreak,
      stats.elo,
      stats.gamesPlayed,
      timeControl.label,
      timeControl.minutes,
      whiteTime,
    ]
  );

  const checkNaturalGameOver = useCallback(
    (c: Chess): boolean => {
      if (!c.isGameOver()) return false;
      if (c.isCheckmate()) {
        const winnerColor: PieceColor = c.turn() === 'w' ? 'b' : 'w';
        const res =
          gameMode === 'passplay'
            ? winnerColor === 'w'
              ? 'win'
              : 'loss'
            : winnerColor === playerColor
              ? 'win'
              : 'loss';
        const label = winnerColor === 'w' ? 'White wins by checkmate' : 'Black wins by checkmate';
        finalizeGame(res, label);
        return true;
      }
      let drawReason = 'Draw by rule';
      if (c.isStalemate()) drawReason = 'Draw by stalemate';
      else if (c.isThreefoldRepetition()) drawReason = 'Draw by threefold repetition';
      else if (c.isInsufficientMaterial()) drawReason = 'Draw by insufficient material';
      finalizeGame('draw', drawReason);
      return true;
    },
    [finalizeGame, gameMode, playerColor]
  );

  const applyMoveToBoard = useCallback(
    (move: Move, isBotMove: boolean) => {
      const c = chessRef.current;
      const newFen = c.fen();
      setFen(newFen);
      setHint(null);
      setPlyCounter((p) => p + 1);
      const nextPlyCount = Math.max(c.history().length, plyCounter + 1);

      setLastMove({
        from: move.from,
        to: move.to,
        captured: move.captured,
        capturedColor: move.captured ? (move.color === 'w' ? 'b' : 'w') : undefined,
      });

      if (timeControl.minutes > 0 && timeControl.increment > 0) {
        if (move.color === 'w') setWhiteTime((t) => t + timeControl.increment);
        else setBlackTime((t) => t + timeControl.increment);
      }

      const newEval = evaluateBoard(c);
      setEvalCp(newEval);
      setEvalHistory((prev) => [...prev.slice(-48), newEval]);
      const liveProb = computeWinProbability(newEval, playerColor);
      if (liveProb.winPct < minWinPctSeenRef.current) {
        minWinPctSeenRef.current = liveProb.winPct;
      }
      setOpeningName(detectOpeningName(c.history()));

      // Opening Guide (Learning-Only) route tracking & deviation win-probability check
      if (gameMode === 'openinglab') {
        const activeOp = getOpeningById(activeOpeningIdRef.current);
        const histSan = c.history();
        const stillOnBook = doesHistoryMatchOpeningPrefix(histSan, activeOp);
        if (stillOnBook) {
          openingDeviatedRef.current = false;
          setOpeningDeviated(false);
          setOpeningRecoveryMove(null);
          if (histSan.length >= activeOp.steps.length) {
            setOpeningBookCompleted(true);
            openingCompletedThisMatchRef.current = true;
            if (!isBotMove) {
              triggerBanner(`${activeOp.name} Mastered · Free Play Active`);
            }
            requestOpeningEval(newFen, playerColor, gameIdRef.current);
          } else {
            setOpeningBookCompleted(false);
            setOpeningWinProb(computeWinProbability(newEval, playerColor));
          }
        } else {
          const justDeviated = !openingDeviatedRef.current;
          openingDeviatedRef.current = true;
          setOpeningDeviated(true);
          setOpeningBookCompleted(false);
          if (justDeviated && !isBotMove) {
            triggerBanner('Custom Path · Live Win Odds Active');
          }
          requestOpeningEval(newFen, playerColor, gameIdRef.current);
        }
      }

      // Bounty Hunt tracking
      let specialCuePlayed = false;
      if (gameMode === 'bounty' && !bountyClaimedRef.current && bountySquareRef.current) {
        if (!isBotMove && move.to === bountySquareRef.current && move.captured) {
          bountyClaimedRef.current = true;
          setBountyClaimed(true);
          bountySquareRef.current = null;
          setBountySquare(null);
          triggerHaptic('shatter', settings.hapticsEnabled, settings.soundEnabled);
          triggerBanner('Bounty Claimed · 2× ELO Active');
          specialCuePlayed = true;
        } else if (isBotMove && move.from === bountySquareRef.current) {
          bountySquareRef.current = move.to;
          setBountySquare(move.to);
        } else if (nextPlyCount >= 30) {
          bountySquareRef.current = null;
          setBountySquare(null);
          triggerBanner('Bounty Escaped (15-move window closed)');
        }
      }

      // Off-thread Brilliancy (!!) + Move Stamp Callout on Player Moves (0ms main-thread block!)
      if (!isBotMove && gameMode !== 'openinglab') {
        const worker = getBotWorker();
        const currentGameId = gameIdRef.current;
        const moveSnap = move;
        if (worker) {
          const reqId = ++workerReqIdRef.current;
          const handleEvalMoveMsg = (
            ev: MessageEvent<{
              type?: string;
              requestId: number;
              brilliancy?: { isBrilliancy: boolean; title: string; description: string };
              stamp?: { badge: '!!' | '!' | '?!' | '?' | '??'; label: string } | null;
            }>
          ) => {
            if (ev.data.requestId !== reqId) return;
            worker.removeEventListener('message', handleEvalMoveMsg);
            worker.removeEventListener('error', handleEvalMoveErr);
            if (gameIdRef.current !== currentGameId) return;

            const stamp = ev.data.stamp ?? null;
            const br = ev.data.brilliancy;

            if (moveStampTimerRef.current) {
              clearTimeout(moveStampTimerRef.current);
            }
            if (stamp) {
              setMoveStamp({ square: moveSnap.to, badge: stamp.badge, label: stamp.label });
              moveStampTimerRef.current = window.setTimeout(() => {
                setMoveStamp((cur) => (cur?.square === moveSnap.to ? null : cur));
              }, 2000);
            } else {
              setMoveStamp(null);
            }

            if (br?.isBrilliancy) {
              triggerHaptic('brilliancy', settings.hapticsEnabled, settings.soundEnabled);
              triggerBanner(`!! ${br.title}`);
              const record: BrilliancyRecord = {
                id: `br-${Date.now()}`,
                dateIso: new Date().toISOString(),
                san: moveSnap.san,
                from: moveSnap.from,
                to: moveSnap.to,
                fenBefore: moveSnap.before,
                fenAfter: newFen,
                opponentName: gameMode === 'passplay' ? 'Local Challenger' : opponent.name,
                title: br.title,
                description: br.description,
                playerColor,
              };
              setStats((prev) => {
                const list = prev.brilliancies ?? [];
                if (list.some((x) => x.fenBefore === record.fenBefore && x.san === record.san)) {
                  return prev;
                }
                const updated: PlayerStats = {
                  ...prev,
                  brilliancies: [record, ...list].slice(0, 24),
                };
                saveStats(updated);
                return updated;
              });
            }
          };

          const handleEvalMoveErr = () => {
            worker.removeEventListener('message', handleEvalMoveMsg);
            worker.removeEventListener('error', handleEvalMoveErr);
          };

          worker.addEventListener('message', handleEvalMoveMsg);
          worker.addEventListener('error', handleEvalMoveErr);
          worker.postMessage({
            type: 'evaluatePlayerMove',
            requestId: reqId,
            fenBefore: moveSnap.before,
            move: moveSnap,
            evalAfterCp: newEval,
          });
        }
      }

      if (!specialCuePlayed) {
        if (c.inCheck()) {
          triggerHaptic('check', settings.hapticsEnabled, settings.soundEnabled);
        } else if (move.captured) {
          triggerHaptic('capture', settings.hapticsEnabled, settings.soundEnabled);
        } else {
          triggerHaptic('move', settings.hapticsEnabled, settings.soundEnabled);
        }
      }

      if (!isBotMove && (settings.teachingEnabled || gameMode === 'teaching')) {
        setCoachNote(explainMove(move.before, move));
      } else if (isBotMove) {
        setCoachNote(`${opponent.name} played ${move.san}.`);
      }

      // King of the Hill win check
      if (
        gameMode === 'koth' &&
        move.piece === 'k' &&
        (move.to === 'd4' || move.to === 'd5' || move.to === 'e4' || move.to === 'e5')
      ) {
        const res = move.color === playerColor ? 'win' : 'loss';
        finalizeGame(
          res,
          `${move.color === 'w' ? 'White' : 'Black'} King claimed the Hill (${move.to})`
        );
        return true;
      }

      // Three-Check Chaos counter & instant win
      if (gameMode === 'threecheck' && c.inCheck()) {
        const nextCounts = {
          ...threeChecksRef.current,
          [move.color]: threeChecksRef.current[move.color] + 1,
        };
        threeChecksRef.current = nextCounts;
        setThreeChecks(nextCounts);
        if (nextCounts[move.color] >= 3) {
          const res = move.color === playerColor ? 'win' : 'loss';
          finalizeGame(
            res,
            `${move.color === 'w' ? 'White' : 'Black'} delivered 3 checks`
          );
          return true;
        }
        triggerBanner(`Check ${nextCounts[move.color]}/3 delivered!`);
      }

      return checkNaturalGameOver(c);
    },
    [
      checkNaturalGameOver,
      finalizeGame,
      gameMode,
      getBotWorker,
      opponent.name,
      playerColor,
      plyCounter,
      requestOpeningEval,
      settings.hapticsEnabled,
      settings.soundEnabled,
      settings.teachingEnabled,
      timeControl.increment,
      timeControl.minutes,
      triggerBanner,
    ]
  );

  const finishBotTurnMove = useCallback(
    (botMove: { from: string; to: string; promotion?: string } | null, currentGameId: number) => {
      if (gameIdRef.current !== currentGameId) return;
      const activeChess = chessRef.current;
      if (activeChess.isGameOver() || activeChess.turn() === playerColor) {
        setBotThinking(false);
        return;
      }
      let gameEnded = false;
      if (botMove) {
        try {
          const played = activeChess.move(botMove);
          if (played) {
            gameEnded = Boolean(applyMoveToBoard(played, true));
          }
        } catch {
          // Ignore stale move
        }
      }
      setBotThinking(false);

      const pendingPremove = premoveRef.current;
      if (pendingPremove) {
        premoveRef.current = null;
        setPremove(null);
        if (!gameEnded && !activeChess.isGameOver() && activeChess.turn() === playerColor) {
          window.setTimeout(() => {
            if (gameIdRef.current !== currentGameId) return;
            handlePlayerMoveRef.current?.(pendingPremove.from, pendingPremove.to, 'q');
          }, 42);
        }
      }
    },
    [applyMoveToBoard, playerColor]
  );

  const scheduleBotTurn = useCallback(() => {
    if (gameMode === 'passplay' || gameResult) return;
    const c = chessRef.current;
    if (c.isGameOver() || c.turn() === playerColor) return;

    const currentGameId = gameIdRef.current;
    setBotThinking(true);
    const delay = 110 + Math.floor(Math.random() * 30);

    botTimeoutRef.current = window.setTimeout(() => {
      if (gameIdRef.current !== currentGameId) return;
      const activeChess = chessRef.current;
      if (activeChess.isGameOver() || activeChess.turn() === playerColor) {
        setBotThinking(false);
        return;
      }

      const fenSnap = activeChess.fen();
      const historySnap = activeChess.history();
      const plySnap = historySnap.length;

      // In Opening Guide mode, play the exact scripted book reply while player is on the Golden Route
      if (gameMode === 'openinglab' && !openingDeviatedRef.current) {
        const activeOp = getOpeningById(activeOpeningIdRef.current);
        if (
          doesHistoryMatchOpeningPrefix(historySnap, activeOp) &&
          plySnap < activeOp.steps.length
        ) {
          const scripted = activeOp.steps[plySnap];
          finishBotTurnMove({ from: scripted.from, to: scripted.to }, currentGameId);
          return;
        }
      }

      const worker = getBotWorker();
      if (worker) {
        try {
          const reqId = ++workerReqIdRef.current;

          const handleMessage = (
            ev: MessageEvent<{ requestId: number; move: { from: string; to: string; promotion?: string } | null }>
          ) => {
            if (ev.data.requestId !== reqId) return;
            worker.removeEventListener('message', handleMessage);
            worker.removeEventListener('error', handleError);
            finishBotTurnMove(ev.data.move, currentGameId);
          };

          const handleError = () => {
            worker.removeEventListener('message', handleMessage);
            worker.removeEventListener('error', handleError);
            const fallbackMove = chooseBotMove(fenSnap, opponent, plySnap, gameMode);
            finishBotTurnMove(fallbackMove, currentGameId);
          };

          worker.addEventListener('message', handleMessage);
          worker.addEventListener('error', handleError);
          worker.postMessage({
            type: 'botMove',
            requestId: reqId,
            fen: fenSnap,
            opponent,
            plyCount: plySnap,
            gameMode,
          });
          return;
        } catch {
          // Fall through to synchronous calculation if Web Worker fails
        }
      }

      const botMove = chooseBotMove(fenSnap, opponent, plySnap, gameMode);
      finishBotTurnMove(botMove, currentGameId);
    }, delay);
  }, [finishBotTurnMove, gameMode, gameResult, getBotWorker, opponent, playerColor]);

  const handlePlayerMove = useCallback(
    (from: string, to: string, promotion?: PieceType): boolean => {
      if (gameResult || botThinking) return false;
      const c = chessRef.current;
      if (gameMode !== 'passplay' && c.turn() !== playerColor) return false;

      let move: Move | null = null;
      try {
        move = c.move({ from, to, promotion: promotion ?? 'q' });
      } catch {
        move = null;
      }
      if (!move) {
        triggerHaptic('error', settings.hapticsEnabled, settings.soundEnabled);
        return false;
      }

      playerMovesRef.current += 1;
      const ended = applyMoveToBoard(move, false);

      // Gauntlet Perk: Twin Knight Leap (double move when moving a Knight!)
      if (
        !ended &&
        gameMode === 'gauntlet' &&
        twinKnightArmed &&
        !perkUsage.twinKnightUsed &&
        move.piece === 'n'
      ) {
        const parts = c.fen().split(' ');
        parts[1] = playerColor;
        parts[3] = '-';
        try {
          c.load(parts.join(' '));
          setFen(c.fen());
          setPerkUsage((u) => ({ ...u, twinKnightUsed: true }));
          setTwinKnightArmed(false);
          triggerHaptic('brilliancy', settings.hapticsEnabled, settings.soundEnabled);
          triggerBanner('Twin Knight Leap · Extra Move!');
          return true;
        } catch {
          setTwinKnightArmed(false);
        }
      }

      if (!ended) {
        scheduleBotTurn();
      }
      return true;
    },
    [
      applyMoveToBoard,
      botThinking,
      gameMode,
      gameResult,
      perkUsage.twinKnightUsed,
      playerColor,
      scheduleBotTurn,
      settings.hapticsEnabled,
      settings.soundEnabled,
      triggerBanner,
      twinKnightArmed,
    ]
  );

  useEffect(() => {
    handlePlayerMoveRef.current = handlePlayerMove;
  }, [handlePlayerMove]);

  const startNewMatch = useCallback(
    (config: {
      mode: GameMode;
      opponent: BotOpponent;
      timeControl: TimeControl;
      playerColor: PieceColor;
      initialFen?: string;
      briefing?: string;
      preserveGauntlet?: GauntletState;
      preserveCup?: KnockoutCupState;
      preserveLadderWins?: number;
      endgameBoss?: EndgameBossTrial;
      openingId?: string;
    }) => {
      if (botTimeoutRef.current) {
        clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      gameIdRef.current += 1;
      activeSavedGameIdRef.current = null;
      playerMovesRef.current = 0;
      threeChecksRef.current = { w: 0, b: 0 };
      setThreeChecks({ w: 0, b: 0 });
      minWinPctSeenRef.current = 50;
      openingCompletedThisMatchRef.current = false;
      lastTickSecRef.current = -1;
      setEvalHistory([20]);
      lastCustomInitialFenRef.current = config.initialFen;
      endgameBossRef.current = config.endgameBoss
        ? { id: config.endgameBoss.id, goal: config.endgameBoss.goal }
        : null;

      let gState = config.preserveGauntlet ?? DEFAULT_GAUNTLET;
      let effectiveOpponent = config.opponent;
      if (config.mode === 'gauntlet' && !config.preserveGauntlet) {
        const ids = buildGauntletOpponentIds(stats.elo);
        gState = {
          active: true,
          stage: 1,
          totalStages: 5,
          perks: [],
          opponentIds: ids,
        };
        effectiveOpponent = BOT_OPPONENTS.find((b) => b.id === ids[0]) ?? config.opponent;
      }
      setGauntletState(gState);
      setGauntletDraftOptions(null);

      // 8-Bot Knockout Cup bracket initialization
      if (config.mode === 'cup') {
        if (config.preserveCup) {
          setCupState(config.preserveCup);
        } else {
          const built = buildKnockoutCup(stats.elo);
          setCupState(built.cup);
          effectiveOpponent = built.firstOpponent;
        }
      } else {
        setCupState({
          active: false,
          round: 1,
          opponentIds: [],
          bracketNames: [],
          defeatedCount: 0,
        });
      }

      // Bullet Ladder rung tracking
      if (config.mode === 'ladder') {
        setLadderWins(config.preserveLadderWins ?? 0);
      } else {
        setLadderWins(0);
      }
      setPerkUsage({
        undoShieldUsed: false,
        twinKnightUsed: false,
        rank7Used: false,
        ironKingUsed: false,
      });
      setTwinKnightArmed(false);

      // Opening Guide configuration
      const openingSpec =
        config.mode === 'openinglab'
          ? getOpeningById(config.openingId ?? activeOpeningIdRef.current)
          : null;
      const effectivePlayerColor = openingSpec ? openingSpec.playerColor : config.playerColor;
      const effectiveTimeControl: TimeControl =
        config.mode === 'openinglab'
          ? {
              id: 'untimed-learning',
              label: 'Learning',
              category: 'Untimed',
              minutes: 0,
              increment: 0,
            }
          : config.timeControl;

      if (openingSpec) {
        activeOpeningIdRef.current = openingSpec.id;
        setActiveOpeningId(openingSpec.id);
        openingDeviatedRef.current = false;
        setOpeningDeviated(false);
        setOpeningBookCompleted(false);
        setOpeningRecoveryMove(null);
        setOpeningEvalLoading(false);
        setOpeningWinProb(computeWinProbability(20, openingSpec.playerColor));
      }

      const chess = new Chess();
      if (config.initialFen && config.mode !== 'openinglab') {
        try {
          chess.load(config.initialFen);
        } catch {
          // Fallback to standard starting position
        }
      }
      chessRef.current = chess;
      const startFen = chess.fen();
      setFen(startFen);
      setPlyCounter(0);
      setGameMode(config.mode);
      setOpponent(effectiveOpponent);
      setTimeControl(effectiveTimeControl);
      setPlayerColor(effectivePlayerColor);

      const tempoBonus =
        config.mode === 'gauntlet' && gState.perks.includes('tempo_surge') ? 45 : 0;
      const baseSeconds = effectiveTimeControl.minutes * 60;
      setWhiteTime(
        baseSeconds > 0 ? baseSeconds + (effectivePlayerColor === 'w' ? tempoBonus : 0) : 0
      );
      setBlackTime(
        baseSeconds > 0 ? baseSeconds + (effectivePlayerColor === 'b' ? tempoBonus : 0) : 0
      );

      // Bounty Hunt target selection
      if (config.mode === 'bounty') {
        const oppCol: PieceColor = effectivePlayerColor === 'w' ? 'b' : 'w';
        const target = pickBountySquare(startFen, oppCol);
        bountySquareRef.current = target;
        setBountySquare(target);
        bountyClaimedRef.current = false;
        setBountyClaimed(false);
      } else {
        bountySquareRef.current = null;
        setBountySquare(null);
        bountyClaimedRef.current = false;
        setBountyClaimed(false);
      }

      setLastMove(null);
      setHint(null);
      setGameResult(null);
      setBotThinking(false);
      premoveRef.current = null;
      setPremove(null);
      setMoveStamp(null);
      setOpeningName(openingSpec ? openingSpec.name : null);
      setEvalCp(evaluateBoard(chess));
      setFlashBanner(null);

      setCoachNote(
        config.briefing
          ? config.briefing
          : openingSpec
            ? `${openingSpec.name} — Follow the golden dotted path or branch off to inspect win %.`
            : config.mode === 'gauntlet'
              ? `Gauntlet Stage ${gState.stage}/5 vs ${effectiveOpponent.name}.`
              : config.mode === 'fog'
                ? 'Shadow Board active — enemy squares outside piece vision are veiled.'
                : config.mode === 'blindfold'
                  ? 'Blindfold Fadeout active — pieces fade to dots on move 7 and vanish on moves 11–13.'
                  : config.mode === 'bounty'
                    ? 'Bounty Hunt — capture the marked target within 15 moves for 2× ELO.'
                    : config.mode === 'teaching'
                      ? 'Coach active. Tap Hint anytime for tactical insight.'
                      : config.mode === 'ranked'
                        ? `Brain-matched vs ${effectiveOpponent.name} (${effectiveOpponent.elo} ELO).`
                        : 'Match active. Play with precision.'
      );
      setAnalyzingState(null);
      setView('play');
      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
    },
    [settings.hapticsEnabled, settings.soundEnabled, stats.elo]
  );

  const switchOpeningInGame = useCallback(
    (openingId: string) => {
      const op = getOpeningById(openingId);
      startNewMatch({
        mode: 'openinglab',
        opponent,
        timeControl: {
          id: 'untimed-learning',
          label: 'Learning',
          category: 'Untimed',
          minutes: 0,
          increment: 0,
        },
        playerColor: op.playerColor,
        openingId: op.id,
      });
    },
    [opponent, startNewMatch]
  );

  // If bot plays first (e.g. player chose Black or rescued a Black position)
  useEffect(() => {
    if (
      view === 'play' &&
      !gameResult &&
      gameMode !== 'passplay' &&
      !botThinking &&
      chessRef.current.turn() !== playerColor &&
      !chessRef.current.isGameOver()
    ) {
      scheduleBotTurn();
    }
  }, [view, fen, gameMode, gameResult, playerColor, botThinking, scheduleBotTurn]);

  // Match clock interval (+ Iron King auto-save perk)
  useEffect(() => {
    if (view !== 'play' || gameResult || timeControl.minutes === 0) return;
    if (chessRef.current.history().length === 0 && playerMovesRef.current === 0) return;

    const interval = window.setInterval(() => {
      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWhiteTime((t) => {
          if (
            playerColor === 'w' &&
            gameMode === 'gauntlet' &&
            gauntletState.perks.includes('iron_king') &&
            !perkUsage.ironKingUsed &&
            t <= 3.0
          ) {
            setPerkUsage((u) => ({ ...u, ironKingUsed: true }));
            triggerBanner('Iron King Reserve · +25s Restored!');
            return t + 25;
          }
          if (t <= 10.25 && t > 0.25) {
            const sec = Math.ceil(t);
            if (sec !== lastTickSecRef.current && playerColor === 'w') {
              lastTickSecRef.current = sec;
              triggerHaptic('tick', settings.hapticsEnabled, settings.soundEnabled);
            }
          }
          if (t <= 0.25) {
            finalizeGame(
              gameMode === 'passplay' ? 'loss' : playerColor === 'w' ? 'loss' : 'win',
              'White flagged on time'
            );
            return 0;
          }
          return t - 0.25;
        });
      } else {
        setBlackTime((t) => {
          if (
            playerColor === 'b' &&
            gameMode === 'gauntlet' &&
            gauntletState.perks.includes('iron_king') &&
            !perkUsage.ironKingUsed &&
            t <= 3.0
          ) {
            setPerkUsage((u) => ({ ...u, ironKingUsed: true }));
            triggerBanner('Iron King Reserve · +25s Restored!');
            return t + 25;
          }
          if (t <= 10.25 && t > 0.25) {
            const sec = Math.ceil(t);
            if (sec !== lastTickSecRef.current && playerColor === 'b') {
              lastTickSecRef.current = sec;
              triggerHaptic('tick', settings.hapticsEnabled, settings.soundEnabled);
            }
          }
          if (t <= 0.25) {
            finalizeGame(
              gameMode === 'passplay' ? 'win' : playerColor === 'b' ? 'loss' : 'win',
              'Black flagged on time'
            );
            return 0;
          }
          return t - 0.25;
        });
      }
    }, 250);

    return () => clearInterval(interval);
  }, [
    view,
    fen,
    finalizeGame,
    gameMode,
    gameResult,
    gauntletState.perks,
    perkUsage.ironKingUsed,
    playerColor,
    timeControl.minutes,
    triggerBanner,
  ]);

  useEffect(() => {
    return () => {
      if (botTimeoutRef.current) clearTimeout(botTimeoutRef.current);
      if (moveStampTimerRef.current) clearTimeout(moveStampTimerRef.current);
      if (botWorkerRef.current) {
        botWorkerRef.current.terminate();
        botWorkerRef.current = null;
      }
    };
  }, []);

  const handleUndo = () => {
    if (gameResult || botThinking) return;
    const c = chessRef.current;
    if (c.history().length === 0) return;

    premoveRef.current = null;
    setPremove(null);
    setMoveStamp(null);
    triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);

    if (
      gameMode === 'gauntlet' &&
      gauntletState.perks.includes('undo_shield') &&
      !perkUsage.undoShieldUsed
    ) {
      setPerkUsage((u) => ({ ...u, undoShieldUsed: true }));
      triggerBanner('Undo Shield Consumed (No Penalty)');
    } else if (gameMode === 'ranked') {
      setGameMode('casual');
      setCoachNote('Takeback used — match converted to Unrated Practice.');
    } else {
      setCoachNote('Move undone. Explore a stronger continuation.');
    }

    if (gameMode === 'passplay') {
      c.undo();
    } else {
      if (c.turn() === playerColor && c.history().length >= 2) {
        c.undo();
        c.undo();
      } else {
        c.undo();
      }
    }

    const hist = c.history({ verbose: true });
    const prevLast = hist[hist.length - 1];
    setLastMove(
      prevLast
        ? {
            from: prevLast.from,
            to: prevLast.to,
            captured: prevLast.captured,
            capturedColor: prevLast.captured ? (prevLast.color === 'w' ? 'b' : 'w') : undefined,
          }
        : null
    );
    setFen(c.fen());
    setHint(null);
    const afterUndoEval = evaluateBoard(c);
    setEvalCp(afterUndoEval);

    // In Opening Guide mode, seamlessly restore Golden Route when undoing back onto the book line
    if (gameMode === 'openinglab') {
      const activeOp = getOpeningById(activeOpeningIdRef.current);
      const remainingSan = c.history();
      if (doesHistoryMatchOpeningPrefix(remainingSan, activeOp)) {
        openingDeviatedRef.current = false;
        setOpeningDeviated(false);
        setOpeningBookCompleted(remainingSan.length >= activeOp.steps.length);
        setOpeningRecoveryMove(null);
        setOpeningWinProb(computeWinProbability(afterUndoEval, playerColor));
      } else {
        openingDeviatedRef.current = true;
        setOpeningDeviated(true);
        setOpeningBookCompleted(false);
        requestOpeningEval(c.fen(), playerColor, gameIdRef.current);
      }
    }
  };

  const handleRank7Ascension = () => {
    if (
      gameResult ||
      botThinking ||
      gameMode !== 'gauntlet' ||
      !gauntletState.perks.includes('rank7_ascension') ||
      perkUsage.rank7Used
    ) {
      return;
    }
    const c = chessRef.current;
    if (c.turn() !== playerColor) return;
    const targetRank = playerColor === 'w' ? '7' : '2';
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    let targetSq: Square | null = null;
    for (const f of files) {
      const sq = `${f}${targetRank}` as Square;
      const p = c.get(sq);
      if (p && p.color === playerColor && p.type === 'p') {
        targetSq = sq;
        break;
      }
    }
    if (!targetSq) {
      triggerBanner(`No ${playerColor === 'w' ? '7th' : '2nd'}-rank pawn to crown.`);
      return;
    }

    c.put({ type: 'q', color: playerColor }, targetSq);
    const parts = c.fen().split(' ');
    parts[1] = playerColor === 'w' ? 'b' : 'w';
    parts[3] = '-';
    try {
      c.load(parts.join(' '));
      setFen(c.fen());
      setPerkUsage((u) => ({ ...u, rank7Used: true }));
      triggerHaptic('brilliancy', settings.hapticsEnabled, settings.soundEnabled);
      triggerBanner(`Rank-7 Ascension · Pawn on ${targetSq} crowned!`);
      scheduleBotTurn();
    } catch {
      // Fallback guard
    }
  };

  const handlePickGauntletPerk = (perk: GauntletPerk) => {
    const nextStage = gauntletState.stage + 1;
    const nextOppId = gauntletState.opponentIds[nextStage - 1];
    const nextOpp = BOT_OPPONENTS.find((b) => b.id === nextOppId) ?? opponent;
    const nextGauntlet: GauntletState = {
      ...gauntletState,
      stage: nextStage,
      perks: gauntletState.perks.includes(perk.id)
        ? gauntletState.perks
        : [...gauntletState.perks, perk.id],
    };
    setGauntletDraftOptions(null);
    startNewMatch({
      mode: 'gauntlet',
      opponent: nextOpp,
      timeControl,
      playerColor,
      preserveGauntlet: nextGauntlet,
    });
  };

  const handleHint = () => {
    if (gameResult || botThinking) return;
    triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
    const computed = getComputerHint(chessRef.current.fen());
    if (computed) {
      setHint(computed);
      setCoachNote(`Hint (${computed.san}): ${computed.reason}`);
    }
  };

  const handleResign = () => {
    if (gameResult || (chessRef.current.history().length === 0 && playerMovesRef.current === 0)) {
      return;
    }
    finalizeGame('loss', 'You resigned');
  };

  // Board special overlays
  const fogVisibleSquares = useMemo(() => {
    if (gameMode !== 'fog') return null;
    return getFogVisibleSquares(fen, playerColor);
  }, [gameMode, fen, playerColor]);

  const blindfoldStage: BlindfoldStage = useMemo(() => {
    if (gameMode !== 'blindfold') return 'normal';
    const plies = Math.max(chessRef.current.history().length, plyCounter);
    if (plies < 12) return 'normal';
    if (plies < 20) return 'dots';
    if (plies < 26) return 'hidden';
    return 'normal';
  }, [gameMode, plyCounter]);

  const xrayData = useMemo(() => {
    if (!settings.xrayEnabled || view !== 'play') return null;
    return computeXRayThreats(fen, gameMode === 'passplay' ? chessRef.current.turn() : playerColor);
  }, [settings.xrayEnabled, view, fen, gameMode, playerColor]);

  const capturedInfo = useMemo(() => getCapturedSummary(fen), [fen]);
  const whiteEvalPct = useMemo(() => {
    const clamped = Math.max(-700, Math.min(700, evalCp));
    return 50 + (clamped / 700) * 45;
  }, [evalCp]);

  const topColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = playerColor;
  const topCaptured = topColor === 'w' ? capturedInfo.whiteCaptured : capturedInfo.blackCaptured;
  const bottomCaptured =
    bottomColor === 'w' ? capturedInfo.whiteCaptured : capturedInfo.blackCaptured;
  const topMatLead =
    topColor === 'w' ? capturedInfo.materialDiffWhite : -capturedInfo.materialDiffWhite;
  const bottomMatLead =
    bottomColor === 'w' ? capturedInfo.materialDiffWhite : -capturedInfo.materialDiffWhite;

  const currentTurn = chessRef.current.turn();

  // Opening Guide Golden Dotted Route & Step Metadata
  const activeOpening = useMemo(() => getOpeningById(activeOpeningId), [activeOpeningId]);

  const openingGuideState = useMemo(() => {
    if (gameMode !== 'openinglab') {
      return {
        goldenRoute: [] as GoldenRouteStep[],
        currentStep: null,
        playerStepIndex: 0,
        totalPlayerSteps: 0,
      };
    }

    const hist = chessRef.current.history();
    const ply = hist.length;
    const totalPlayerSteps = activeOpening.steps.filter((_, idx) =>
      activeOpening.playerColor === 'w' ? idx % 2 === 0 : idx % 2 === 1
    ).length;

    const completedPlayerSteps = hist.filter((_, idx) =>
      activeOpening.playerColor === 'w' ? idx % 2 === 0 : idx % 2 === 1
    ).length;

    if (gameResult || botThinking || currentTurn !== playerColor) {
      return {
        goldenRoute: [] as GoldenRouteStep[],
        currentStep: activeOpening.steps[Math.min(ply, activeOpening.steps.length - 1)] ?? null,
        playerStepIndex: Math.min(completedPlayerSteps, totalPlayerSteps),
        totalPlayerSteps,
      };
    }

    if (!openingDeviated && !openingBookCompleted && ply < activeOpening.steps.length) {
      const steps: GoldenRouteStep[] = [];
      const primary = activeOpening.steps[ply];
      if (primary) {
        steps.push({
          from: primary.from,
          to: primary.to,
          san: primary.san,
          stepNumber: 1,
          isPrimary: true,
        });
      }
      // Show up to 2 upcoming golden dotted steps for the player's planned route
      let previewNum = 2;
      for (let idx = ply + 2; idx < activeOpening.steps.length && previewNum <= 3; idx += 2) {
        const nextPlanned = activeOpening.steps[idx];
        steps.push({
          from: nextPlanned.from,
          to: nextPlanned.to,
          san: nextPlanned.san,
          stepNumber: previewNum,
          isPrimary: false,
        });
        previewNum++;
      }
      return {
        goldenRoute: steps,
        currentStep: primary ?? null,
        playerStepIndex: Math.min(completedPlayerSteps + 1, totalPlayerSteps),
        totalPlayerSteps,
      };
    }

    // Off-book custom path or post-book free play: show golden dotted recovery/winning route
    const recoveryRoute: GoldenRouteStep[] = openingRecoveryMove
      ? [
          {
            from: openingRecoveryMove.from,
            to: openingRecoveryMove.to,
            san: openingRecoveryMove.san,
            stepNumber: 1,
            isPrimary: true,
          },
        ]
      : [];

    return {
      goldenRoute: recoveryRoute,
      currentStep: null,
      playerStepIndex: Math.min(completedPlayerSteps, totalPlayerSteps),
      totalPlayerSteps,
    };
  }, [
    activeOpening,
    botThinking,
    currentTurn,
    fen,
    gameMode,
    gameResult,
    openingBookCompleted,
    openingDeviated,
    openingRecoveryMove,
    playerColor,
  ]);

  const matchWinProb = useMemo<WinProbability>(() => {
    if (gameResult) {
      if (gameResult.result === 'win') {
        return {
          winPct: 100,
          drawPct: 0,
          lossPct: 0,
          canWin: true,
          verdict: 'Victory',
          evalCp,
        };
      }
      if (gameResult.result === 'loss') {
        return {
          winPct: 0,
          drawPct: 0,
          lossPct: 100,
          canWin: false,
          verdict: 'Defeat',
          evalCp,
        };
      }
      return {
        winPct: 0,
        drawPct: 100,
        lossPct: 0,
        canWin: false,
        verdict: 'Draw',
        evalCp,
      };
    }
    if (gameMode === 'openinglab') {
      return openingWinProb;
    }
    return computeWinProbability(evalCp, gameMode === 'passplay' ? 'w' : playerColor);
  }, [evalCp, gameMode, gameResult, openingWinProb, playerColor]);

  const handleSaveCurrentGame = useCallback(() => {
    if (gameResult) return;
    const c = chessRef.current;
    const currentFen = c.fen();
    const currentPgn = c.pgn();
    const movesCount = Math.max(c.history().length, plyCounter);

    const modeTitle =
      gameMode === 'openinglab'
        ? `Opening · ${activeOpening.shortName}`
        : gameMode === 'passplay'
          ? 'Local 2-Player Match'
          : gameMode === 'gauntlet'
            ? `Gauntlet Stg ${gauntletState.stage}/${gauntletState.totalStages} · ${opponent.name}`
            : `vs ${opponent.name} (${opponent.elo})`;

    const slotId = activeSavedGameIdRef.current ?? `saved-${Date.now()}`;
    activeSavedGameIdRef.current = slotId;

    const record: SavedGameRecord = {
      id: slotId,
      savedAtIso: new Date().toISOString(),
      title: modeTitle,
      mode: gameMode,
      fen: currentFen,
      pgn: currentPgn,
      playerColor,
      opponent,
      timeControl,
      whiteTime,
      blackTime,
      movesCount,
      winPct: matchWinProb.winPct,
      drawPct: matchWinProb.drawPct,
      lossPct: matchWinProb.lossPct,
      openingId: gameMode === 'openinglab' ? activeOpeningIdRef.current : undefined,
      gauntletState: gameMode === 'gauntlet' ? gauntletState : undefined,
      threeChecks: gameMode === 'threecheck' ? { ...threeChecksRef.current } : undefined,
      bountySquare: gameMode === 'bounty' ? bountySquareRef.current : undefined,
      bountyClaimed: gameMode === 'bounty' ? bountyClaimedRef.current : undefined,
      initialFen: lastCustomInitialFenRef.current,
    };

    setSavedGames((prev) => {
      const next = [record, ...prev.filter((g) => g.id !== slotId)].slice(0, 20);
      saveSavedGames(next);
      return next;
    });
    triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
    triggerBanner('Game Saved · Resume anytime from Dashboard or Analytics');
  }, [
    activeOpening.shortName,
    blackTime,
    gameMode,
    gameResult,
    gauntletState,
    matchWinProb.drawPct,
    matchWinProb.lossPct,
    matchWinProb.winPct,
    opponent,
    playerColor,
    plyCounter,
    settings.hapticsEnabled,
    settings.soundEnabled,
    timeControl,
    triggerBanner,
    whiteTime,
  ]);

  const handleResumeSavedGame = useCallback(
    (saved: SavedGameRecord) => {
      if (botTimeoutRef.current) {
        clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      gameIdRef.current += 1;
      activeSavedGameIdRef.current = saved.id;

      const chess = new Chess();
      let restored = false;
      if (saved.pgn && saved.pgn.trim().length > 0) {
        try {
          chess.loadPgn(saved.pgn);
          if (chess.fen() === saved.fen) {
            restored = true;
          }
        } catch {
          restored = false;
        }
      }
      if (!restored) {
        try {
          chess.load(saved.fen);
        } catch {
          // fallback to starting position if corrupted
        }
      }

      chessRef.current = chess;
      const hist = chess.history({ verbose: true });
      const prevLast = hist[hist.length - 1];
      const restoredEval = evaluateBoard(chess);

      lastCustomInitialFenRef.current = saved.initialFen;
      endgameBossRef.current = null;
      playerMovesRef.current = Math.ceil(Math.max(hist.length, saved.movesCount) / 2);

      const tcChecks = saved.threeChecks ?? { w: 0, b: 0 };
      threeChecksRef.current = tcChecks;
      setThreeChecks(tcChecks);

      bountySquareRef.current = saved.bountySquare ?? null;
      setBountySquare(saved.bountySquare ?? null);
      bountyClaimedRef.current = Boolean(saved.bountyClaimed);
      setBountyClaimed(Boolean(saved.bountyClaimed));

      setGauntletState(saved.gauntletState ?? DEFAULT_GAUNTLET);
      setGauntletDraftOptions(null);
      setTwinKnightArmed(false);

      setGameMode(saved.mode);
      setOpponent(saved.opponent);
      setTimeControl(saved.timeControl);
      setPlayerColor(saved.playerColor);
      setWhiteTime(saved.whiteTime);
      setBlackTime(saved.blackTime);
      setFen(chess.fen());
      setPlyCounter(Math.max(hist.length, saved.movesCount));
      setLastMove(
        prevLast
          ? {
              from: prevLast.from,
              to: prevLast.to,
              captured: prevLast.captured,
              capturedColor: prevLast.captured ? (prevLast.color === 'w' ? 'b' : 'w') : undefined,
            }
          : null
      );
      setHint(null);
      setGameResult(null);
      setBotThinking(false);
      premoveRef.current = null;
      setPremove(null);
      setMoveStamp(null);
      setEvalCp(restoredEval);
      setOpeningName(detectOpeningName(chess.history()));
      setAnalyzingState(null);

      if (saved.mode === 'openinglab') {
        const opSpec = getOpeningById(saved.openingId ?? activeOpeningIdRef.current);
        activeOpeningIdRef.current = opSpec.id;
        setActiveOpeningId(opSpec.id);
        const histSan = chess.history();
        const onBook = doesHistoryMatchOpeningPrefix(histSan, opSpec);
        openingDeviatedRef.current = !onBook;
        setOpeningDeviated(!onBook);
        setOpeningBookCompleted(onBook && histSan.length >= opSpec.steps.length);
        setOpeningRecoveryMove(null);
        setOpeningWinProb(computeWinProbability(restoredEval, saved.playerColor));
        if (!onBook || histSan.length >= opSpec.steps.length) {
          requestOpeningEval(chess.fen(), saved.playerColor, gameIdRef.current);
        }
      }

      setCoachNote(`Resumed: ${saved.title}`);
      setView('play');
      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
      triggerBanner(`Resumed · ${saved.title}`);
    },
    [requestOpeningEval, settings.hapticsEnabled, settings.soundEnabled, triggerBanner]
  );

  const handleDeleteSavedGame = useCallback(
    (id: string) => {
      if (activeSavedGameIdRef.current === id) {
        activeSavedGameIdRef.current = null;
      }
      setSavedGames((prev) => {
        const next = prev.filter((g) => g.id !== id);
        saveSavedGames(next);
        return next;
      });
      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
    },
    [settings.hapticsEnabled, settings.soundEnabled]
  );

  const handleSetPremove = useCallback(
    (pm: PremoveSpec | null) => {
      premoveRef.current = pm;
      setPremove(pm);
      if (pm) triggerHaptic('premove', settings.hapticsEnabled, settings.soundEnabled);
    },
    [settings.hapticsEnabled, settings.soundEnabled]
  );

  const handleBoardSquareSelect = useCallback(
    (sq: string | null) => {
      if (sq) triggerHaptic('select', settings.hapticsEnabled, settings.soundEnabled);
    },
    [settings.hapticsEnabled, settings.soundEnabled]
  );

  // Dashboard Derived Signals
  const dailyStreak = useMemo(() => computeDailyStreak(stats.activityDays), [stats.activityDays]);
  const todayKey = getLocalDateKey();
  const todayDailyPuzzle = useMemo(() => getDailyPuzzle(todayKey), [todayKey]);
  const todayDailyRecord = useMemo(
    () => (stats.dailyHistory ?? []).find((d) => d.dateKey === todayKey) ?? null,
    [stats.dailyHistory, todayKey]
  );

  const activeNemesis = useMemo(() => {
    const map = stats.botRivalries ?? {};
    let best: { bot: BotOpponent; consecutiveLosses: number } | null = null;
    for (const bot of BOT_OPPONENTS) {
      const rec = map[bot.id];
      if (rec && rec.consecutiveLosses >= 2) {
        if (!best || rec.consecutiveLosses > best.consecutiveLosses) {
          best = { bot, consecutiveLosses: rec.consecutiveLosses };
        }
      }
    }
    return best;
  }, [stats.botRivalries]);

  const nextMasterOpponent = useMemo(() => {
    const sorted = [...BOT_OPPONENTS].sort((a, b) => a.elo - b.elo);
    return sorted.find((b) => b.elo > opponent.elo) ?? null;
  }, [opponent.elo]);

  return (
    <div className="w-full h-[100dvh] bg-black flex justify-center overflow-hidden relative">
      {/* Obsidian Desktop Outer Backdrop Echo */}
      <img
        src="/assets/aistudio/c21f0c833ce9cb8ea6d9cb97bbf9a093_2376371e.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center scale-105 opacity-[0.58] brightness-[1.02] contrast-[1.15] blur-[4px] pointer-events-none select-none"
      />
      {/* Strict Portrait Monolith Container (borderless edges) */}
      <div className="w-full max-w-[460px] h-full bg-black flex flex-col overflow-hidden relative shadow-[0_28px_90px_rgba(0,0,0,0.75)]">
        {/* Transparent Obsidian King & Marble Chess Wallpaper */}
        <div className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden">
          <img
            src="/assets/aistudio/c21f0c833ce9cb8ea6d9cb97bbf9a093_2376371e.jpg"
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-center opacity-[0.9] brightness-[1.06] contrast-[1.14]"
          />
          {/* Dynamic Finish-Tinted Ambient Atmosphere */}
          <div
            className="absolute inset-0 transition-colors duration-500"
            style={{
              background: `radial-gradient(circle at 20% 15%, ${finishPalette.glowRgba}, transparent 55%), linear-gradient(180deg, ${finishPalette.bgTintRgba} 0%, rgba(0,0,0,0.08) 50%, rgba(0,0,0,0.28) 100%)`,
            }}
          />
          {/* GPU Floating Ambient Dust Particles */}
          {[
            { left: '14%', top: '76%', size: 2.5, dur: '11s', delay: '0s' },
            { left: '34%', top: '84%', size: 2, dur: '13s', delay: '2.2s' },
            { left: '58%', top: '72%', size: 3, dur: '10.5s', delay: '4.1s' },
            { left: '78%', top: '88%', size: 2, dur: '12.5s', delay: '1.4s' },
            { left: '86%', top: '64%', size: 2.5, dur: '14s', delay: '3.6s' },
            { left: '24%', top: '58%', size: 2, dur: '11.8s', delay: '5.3s' },
          ].map((pt, i) => (
            <span
              key={i}
              className="ambient-dust absolute rounded-full pointer-events-none"
              style={{
                left: pt.left,
                top: pt.top,
                width: `${pt.size}px`,
                height: `${pt.size}px`,
                backgroundColor: finishPalette.dustColor,
                animationDuration: pt.dur,
                animationDelay: pt.delay,
              }}
            />
          ))}
        </div>
        <div className="relative z-10 flex flex-col flex-1 h-full overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
          {/* 1. CLEAN SINGLE-VIEW DASHBOARD */}
          {view === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 8, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994, transition: { duration: 0.11, ease: [0.4, 0, 1, 1] } }}
              transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="flex flex-col h-full justify-between px-5 pb-5 bg-transparent overflow-y-auto no-scrollbar gpu-layer"
            >
              {/* Top Transparent Obsidian Header with Tappable Passport Brand */}
              <header className="flex items-center justify-between shrink-0 pt-4 pb-2 game-topbar">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                    setPassportOpen(true);
                  }}
                  aria-label="Open SixtyFour Career Passport"
                  className="min-w-0 text-left group active:scale-[0.98] transition-transform"
                >
                  <span className="font-display text-[20px] font-black tracking-[0.06em] text-white leading-none block drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] group-hover:text-[#F5DE9F] transition-colors">
                    SixtyFour
                  </span>
                  <span className="text-[7.5px] uppercase tracking-[0.18em] text-zinc-200 font-extrabold truncate mt-1 block drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
                    {brainProfile.rankTitle} · {stats.elo} ELO · Passport
                  </span>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Daily streak: ${dailyStreak} days`}
                    title={`${dailyStreak}-day streak`}
                    onClick={() => {
                      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                      setLearnFocus({ tab: 'daily', nonce: Date.now() });
                      setView('learn');
                    }}
                    className="h-11 px-2.5 rounded-xl bg-black/55 backdrop-blur-md flex items-center justify-center gap-1 text-white hover:bg-white hover:text-black shadow-[0_6px_16px_rgba(0,0,0,0.45)] active:scale-[0.95] transition-transform transition-colors duration-150"
                  >
                    <Flame className="w-[17px] h-[17px]" />
                    <span className="text-xs font-mono-tabular font-black">{dailyStreak}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Statistics and mistakes"
                    onClick={() => {
                      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                      setView('stats');
                    }}
                    className="w-11 h-11 rounded-xl bg-black/55 backdrop-blur-md flex items-center justify-center text-white hover:bg-white hover:text-black shadow-[0_6px_16px_rgba(0,0,0,0.45)] active:scale-[0.95] transition-transform transition-colors duration-150"
                  >
                    <BarChart3 className="w-[18px] h-[18px]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Settings and piece styles"
                    onClick={() => {
                      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                      setView('settings');
                    }}
                    className="w-11 h-11 rounded-xl bg-black/55 backdrop-blur-md flex items-center justify-center text-white hover:bg-white hover:text-black shadow-[0_6px_16px_rgba(0,0,0,0.45)] active:scale-[0.95] transition-transform transition-colors duration-150"
                  >
                    <Settings className="w-[18px] h-[18px]" />
                  </button>
                </div>
              </header>

              {/* Live Recent Form Strip & ELO Pulse */}
              {matches.length > 0 && (() => {
                const recent = matches.slice(0, 8);
                const netDelta = recent.reduce((acc, m) => acc + (m.eloDelta || 0), 0);
                return (
                  <div className="flex items-center justify-between px-1 pb-1 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-300 mr-0.5">
                        Form
                      </span>
                      {recent.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          title={`${m.result.toUpperCase()} vs ${m.opponentName}`}
                          aria-label={`Review ${m.result} against ${m.opponentName}`}
                          onClick={() => setAnalyzingState({ match: m })}
                          className={`w-2.5 h-2.5 rounded-full active:scale-125 transition-transform ${
                            m.result === 'win'
                              ? 'bg-[#F5DE9F] shadow-[0_0_8px_rgba(245,222,159,0.55)]'
                              : m.result === 'loss'
                                ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.45)]'
                                : 'bg-zinc-400'
                          }`}
                        />
                      ))}
                    </div>
                    <span
                      className={`text-[10.5px] font-mono-tabular font-black ${
                        netDelta >= 0 ? 'text-[#F5DE9F]' : 'text-rose-400'
                      }`}
                    >
                      {netDelta >= 0 ? `+${netDelta}` : netDelta} ELO
                    </span>
                  </div>
                );
              })()}

              {/* Center Interactive Astrolabe Mastery Radar (Spacious Showcase) */}
              <div className="my-auto py-2 flex flex-col items-center">
                <HexagonRadar
                  profile={brainProfile}
                  stats={stats}
                  archetype={chessDNA.archetype}
                  onStartAxisDrill={(axisKey, axisLabel) => {
                    triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                    setLearnFocus({
                      tab: 'rush',
                      axisKey,
                      axisLabel,
                      nonce: Date.now(),
                    });
                    setView('learn');
                  }}
                />
              </div>

              {/* Daily Offline Checkup & Nemesis Alert + Sculpted Command Deck */}
              <div className="space-y-2.5 shrink-0">
                {stats.currentStreak >= 2 && (
                  <div className="flex items-center justify-center gap-1.5 text-[10.5px] font-bold tracking-[0.12em] uppercase text-[#EAD5A8]">
                    <Flame className="w-3.5 h-3.5 text-[#DFC083]" />
                    <span>{stats.currentStreak}-Win Streak · +15% Ranked ELO Surge Active</span>
                  </div>
                )}

                <div className={`grid gap-2 ${activeNemesis ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                      setLearnFocus({ tab: 'daily', nonce: Date.now() });
                      setView('learn');
                    }}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl obsidian-glass-card hover:bg-black/75 text-left active:scale-[0.985] transition-transform transition-colors duration-150"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="text-[9.5px] uppercase tracking-[0.14em] text-[#DFC083] font-bold flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>Daily Checkup</span>
                      </span>
                      <span className="block text-xs font-bold text-white truncate mt-0.5">
                        {todayDailyRecord?.solved
                          ? `Graded ${todayDailyRecord.score.toFixed(2)}/10`
                          : todayDailyPuzzle.title}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono-tabular font-bold text-[#EAD5A8] shrink-0">
                      {todayDailyRecord?.solved ? 'Done ✓' : 'Solve →'}
                    </span>
                  </button>

                  {activeNemesis && (
                    <button
                      type="button"
                      onClick={() =>
                        startNewMatch({
                          mode: 'ranked',
                          opponent: activeNemesis.bot,
                          timeControl,
                          playerColor: 'w',
                          briefing: `Nemesis Rematch vs ${activeNemesis.bot.name} (${activeNemesis.consecutiveLosses} straight losses). Reclaim the board.`,
                        })
                      }
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl obsidian-glass-card hover:bg-[#EAD5A8] hover:text-[#09090B] group text-left active:scale-[0.985] transition-transform transition-colors duration-150"
                    >
                      <div className="min-w-0 pr-1">
                        <span className="text-[9.5px] uppercase tracking-[0.14em] text-[#DFC083] group-hover:text-zinc-800 font-bold flex items-center gap-1">
                          <Flame className="w-3 h-3" />
                          <span>Nemesis ({activeNemesis.consecutiveLosses}L)</span>
                        </span>
                        <span className="block text-xs font-bold truncate mt-0.5">
                          {activeNemesis.bot.name}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-[#EAD5A8] group-hover:text-[#09090B] shrink-0">
                        Duel →
                      </span>
                    </button>
                  )}
                </div>

                {savedGames.length > 0 && (
                  <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl obsidian-glass-card">
                    <button
                      type="button"
                      onClick={() => handleResumeSavedGame(savedGames[0])}
                      className="flex-1 min-w-0 text-left flex items-center gap-2.5 group"
                    >
                      <div className="w-[46px] h-[46px] rounded-md overflow-hidden shrink-0 shadow-md">
                        <Board2D
                          fen={savedGames[0].fen}
                          orientation={savedGames[0].playerColor}
                          pieceStyle={settings.pieceStyle}
                          luxuryFinish={settings.luxuryFinish}
                          showCoordinates={false}
                          interactive={false}
                          onMove={() => false}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[9.5px] uppercase tracking-[0.16em] text-[#EAD5A8] font-black flex items-center gap-1">
                          <Bookmark className="w-3 h-3" />
                          <span>
                            Saved Match{savedGames.length > 1 ? ` (${savedGames.length})` : ''}
                          </span>
                        </span>
                        <span className="block text-xs font-black text-white truncate mt-0.5">
                          {savedGames[0].title}
                        </span>
                        <span className="block text-[10px] font-mono-tabular font-bold text-zinc-300 mt-0.5">
                          Mv {Math.max(1, Math.ceil(savedGames[0].movesCount / 2))} ·{' '}
                          <span className="text-[#F5DE9F]">Win {savedGames[0].winPct}%</span>
                        </span>
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-[#EAD5A8] text-[#09090B] text-[11px] font-black flex items-center gap-1 shrink-0 group-hover:brightness-95 active:scale-95 transition-transform duration-150">
                        <Play className="w-3 h-3 fill-current" />
                        <span>Resume</span>
                      </span>
                    </button>
                    {savedGames.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                          setView('stats');
                        }}
                        className="px-2 py-1.5 rounded-lg bg-black/55 text-[10.5px] font-black text-zinc-200 hover:text-white shrink-0"
                      >
                        All
                      </button>
                    )}
                  </div>
                )}

                {/* Contextual Smart Next Step Prompt */}
                {(() => {
                  const rankInfo = computeNextRankProgress(brainProfile.overallScore);
                  const pendingBlunders = blunderDeck.filter(
                    (b) => !(stats.clearedBlunderKeys ?? []).includes(b.key)
                  ).length;
                  const smartPrompt =
                    pendingBlunders > 0
                      ? {
                          label: `Drill ${pendingBlunders} blunder${pendingBlunders === 1 ? '' : 's'} from your games`,
                          action: () => {
                            setLearnFocus({ tab: 'blunders', nonce: Date.now() });
                            setView('learn');
                          },
                        }
                      : rankInfo.nextTitle
                        ? {
                            label: `${rankInfo.pointsNeeded.toFixed(2)} pts to ${rankInfo.nextTitle}`,
                            action: () => {
                              setArenaReturnView('dashboard');
                              setView('arena');
                            },
                          }
                        : {
                            label: 'Conquer the 8-Bot Knockout Cup',
                            action: () => {
                              setArenaReturnView('dashboard');
                              setView('arena');
                            },
                          };
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                        smartPrompt.action();
                      }}
                      className="w-full flex items-center justify-between px-3 py-1 text-[10.5px] font-bold text-[#EAD5A8] hover:text-white transition-colors"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Zap className="w-3 h-3 shrink-0" />
                        <span className="truncate">{smartPrompt.label}</span>
                      </span>
                      <span className="shrink-0 opacity-80">Go →</span>
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                    setArenaReturnView('dashboard');
                    setView('arena');
                  }}
                  className="w-full h-14 rounded-2xl platinum-cta font-bold text-sm tracking-wide flex items-center justify-center gap-2.5 hover:brightness-95 active:scale-[0.985] transition-transform transition-all duration-150"
                >
                  <Swords className="w-4 h-4" />
                  <span>Start Match</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                    setLearnFocus({ tab: 'modules', nonce: Date.now() });
                    setView('learn');
                  }}
                  className="w-full h-12 rounded-2xl obsidian-cta font-black text-sm tracking-wide flex items-center justify-center gap-2.5 hover:brightness-110 active:scale-[0.985] transition-transform transition-all duration-150"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>SixtyFour Academy</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* 1B. DEDICATED ARENA / START MATCH TAB */}
          {view === 'arena' && (
            <motion.div
              key="arena"
              initial={{ opacity: 0, y: 8, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994, transition: { duration: 0.11, ease: [0.4, 0, 1, 1] } }}
              transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="flex flex-col h-full overflow-hidden gpu-layer"
            >
              <MatchmakingModal
                playerElo={stats.elo}
                brainScore={brainProfile.overallScore}
                currentTimeControl={timeControl}
                matches={matches}
                botRivalries={stats.botRivalries}
                openingMastery={stats.openingMastery}
                cupWins={stats.cupWins ?? 0}
                bulletLadderBest={stats.bulletLadderBest ?? 0}
                chessDNA={chessDNA}
                backLabel={arenaReturnView === 'play' ? 'Match' : 'Dashboard'}
                onClose={() => setView(arenaReturnView)}
                onStartMatch={startNewMatch}
              />
            </motion.div>
          )}

          {/* 2. ACTIVE MATCH VIEW */}
          {view === 'play' && (
            <motion.div
              key="play"
              initial={{ opacity: 0, y: 8, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994, transition: { duration: 0.11, ease: [0.4, 0, 1, 1] } }}
              transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="flex flex-col h-full overflow-hidden relative gpu-layer"
            >
              {/* Match Top Bar */}
              <header className="h-[52px] px-4 game-topbar flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setView('dashboard')}
                  className="flex items-center gap-1.5 text-xs font-black text-zinc-200 hover:text-white min-h-[36px] px-2 -ml-2 rounded-lg active:scale-95 transition-transform duration-150"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Dashboard</span>
                </button>

                <span className="text-xs text-white font-black tracking-wide truncate">
                  {gameMode === 'openinglab'
                    ? `Opening Guide · ${activeOpening.shortName}`
                    : gameMode === 'cup'
                      ? `Cup ${cupState.round === 1 ? 'QF' : cupState.round === 2 ? 'SF' : 'Final'}`
                      : gameMode === 'ladder'
                        ? `Bullet Ladder · ${ladderWins}W`
                        : gameMode === 'gauntlet'
                          ? `Gauntlet ${gauntletState.stage}/${gauntletState.totalStages}`
                      : gameMode === 'koth'
                        ? 'King of the Hill'
                        : gameMode === 'threecheck'
                          ? `3-Check · W ${threeChecks.w}/3 · B ${threeChecks.b}/3`
                          : gameMode === 'asymmetric'
                            ? 'Asymmetric Clash'
                            : gameMode === 'shadowclone'
                              ? 'Shadow Clone Duel'
                              : gameMode === 'endgameboss'
                                ? 'Endgame Boss Trial'
                                : gameMode === 'fog'
                                  ? 'Shadow Board'
                                  : gameMode === 'blindfold'
                                    ? blindfoldStage === 'hidden'
                                      ? 'Blindfold · Hidden'
                                      : blindfoldStage === 'dots'
                                        ? 'Blindfold · Silhouettes'
                                        : 'Blindfold · Visible'
                                    : gameMode === 'bounty'
                                      ? bountyClaimed
                                        ? 'Bounty Claimed (2×)'
                                        : `Bounty · ${bountySquare ?? 'Active'}`
                                      : gameMode === 'timemachine'
                                        ? 'Time-Machine Rescue'
                                        : gameMode === 'ranked'
                                          ? 'Brain-Matched'
                                          : gameMode === 'teaching'
                                            ? 'Guided Coach'
                                            : gameMode === 'passplay'
                                              ? 'Local 2P'
                                              : 'Computer'}
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!gameResult && (
                    <button
                      type="button"
                      onClick={handleSaveCurrentGame}
                      aria-label="Save current game"
                      className="px-2.5 py-1.5 rounded-xl bg-black/55 text-[#EAD5A8] hover:bg-[#EAD5A8] hover:text-[#09090B] text-xs font-bold flex items-center gap-1 active:scale-95 transition-transform transition-colors duration-150 whitespace-nowrap shrink-0"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                      setArenaReturnView('play');
                      setView('arena');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#EAD5A8] text-[#09090B] text-xs font-bold hover:brightness-95 active:scale-95 transition-transform transition-all duration-150 whitespace-nowrap shrink-0"
                  >
                    New
                  </button>
                </div>
              </header>

              {/* Brilliancy / Special Mode Toast */}
              <AnimatePresence>
                {flashBanner && (
                  <motion.div
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute top-[58px] left-4 right-4 z-30 bg-[#EAD5A8] text-[#09090B] px-3.5 py-2 rounded-xl shadow-2xl flex items-center justify-center gap-2 text-xs font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{flashBanner}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <main className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 px-3.5 py-1.5 bg-black/30 overflow-hidden overscroll-none">
                {/* Opponent Strip / Opening Guide HUD — Strictly Fixed Heights so the Board NEVER Shifts */}
                {gameMode === 'openinglab' ? (
                  <div className="space-y-1.5 shrink-0">
                    {/* Switch Any Opening Family Live Inside the Game */}
                    <div className="h-[30px] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {OPENING_GUIDE_LINES.map((op) => {
                        const isActive = op.id === activeOpeningId;
                        return (
                          <button
                            key={op.id}
                            type="button"
                            onClick={() => switchOpeningInGame(op.id)}
                            className={`h-[28px] px-2.5 rounded-xl text-[10.5px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 active:scale-95 transition-transform transition-colors duration-150 ${
                              isActive
                                ? 'bg-[#EAD5A8] text-[#09090B] shadow-md'
                                : 'obsidian-glass-card text-zinc-200 hover:text-white'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                op.playerColor === 'w'
                                  ? isActive
                                    ? 'bg-[#09090B]'
                                    : 'bg-[#F3EEE4]'
                                  : isActive
                                    ? 'bg-zinc-700'
                                    : 'bg-zinc-500'
                              }`}
                            />
                            <span>{op.shortName}</span>
                            {(stats.openingMastery?.[op.id]?.stars ?? 0) > 0 && (
                              <span className="flex items-center gap-0.5 ml-0.5">
                                {Array.from({ length: stats.openingMastery?.[op.id]?.stars ?? 0 }).map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`w-2 h-2 ${
                                      isActive ? 'fill-[#09090B] text-[#09090B]' : 'fill-[#F5DE9F] text-[#F5DE9F]'
                                    }`}
                                  />
                                ))}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Fixed-Height Guided Golden Route & Live Win/Loss % Card */}
                    <div className="h-[80px] px-3 py-2 rounded-2xl obsidian-glass-card flex flex-col justify-between overflow-hidden">
                      {!openingDeviated && !openingBookCompleted ? (
                        <>
                          <div className="flex items-center justify-between gap-2 h-[18px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Compass className="w-3.5 h-3.5 text-[#F2D07D] shrink-0" />
                              <span className="text-[11px] font-bold text-white truncate">
                                Step {openingGuideState.playerStepIndex}/{openingGuideState.totalPlayerSteps}
                                {openingGuideState.currentStep
                                  ? ` · ${openingGuideState.currentStep.title}`
                                  : ''}
                              </span>
                            </div>
                            {openingGuideState.currentStep && currentTurn === playerColor ? (
                              <span className="px-2 py-0.5 rounded-lg bg-[#EAD5A8] text-[#09090B] text-[10px] font-mono-tabular font-black shrink-0 leading-none">
                                {openingGuideState.currentStep.san}
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono-tabular font-bold text-[#DFC083] shrink-0">
                                Book Reply…
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-medium text-zinc-200 truncate leading-tight">
                            {openingGuideState.currentStep?.tip ?? activeOpening.tagline}
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2 h-[18px]">
                            <span className="text-[11px] font-bold text-white truncate">
                              {openingBookCompleted ? 'Opening Complete · ' : 'Custom Path · '}
                              <span
                                className={
                                  matchWinProb.canWin ? 'text-[#F2D07D]' : 'text-rose-300'
                                }
                              >
                                {matchWinProb.verdict}
                              </span>
                            </span>
                            {openingDeviated && (
                              <button
                                type="button"
                                onClick={handleUndo}
                                disabled={botThinking || Boolean(gameResult)}
                                className="px-2 py-0.5 rounded-lg bg-[#EAD5A8] text-[#09090B] text-[10px] font-bold shrink-0 leading-none hover:brightness-95 active:scale-95 transition-transform"
                              >
                                Back to Golden
                              </button>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular h-[14px]">
                            <span className="text-zinc-300 truncate">
                              {openingEvalLoading
                                ? 'Evaluating custom line…'
                                : openingRecoveryMove
                                  ? `Golden recovery: ${openingRecoveryMove.san}`
                                  : matchWinProb.canWin
                                    ? 'Winning chances intact'
                                    : 'Focus on defense'}
                            </span>
                          </div>
                        </>
                      )}

                      {/* Persistent Live Win / Draw / Loss % Bar (Always Visible in Opening Guide) */}
                      <div className="space-y-1">
                        <div className="h-[5px] w-full rounded-full overflow-hidden flex bg-black/70">
                          <div
                            className="h-full transition-[width] duration-200 ease-out"
                            style={{
                              width: `${matchWinProb.winPct}%`,
                              background: 'linear-gradient(90deg, #DFC083 0%, #F7E5B4 100%)',
                            }}
                          />
                          <div
                            className="h-full bg-zinc-400/70 transition-[width] duration-200 ease-out"
                            style={{ width: `${matchWinProb.drawPct}%` }}
                          />
                          <div
                            className="h-full bg-rose-500/75 transition-[width] duration-200 ease-out"
                            style={{ width: `${matchWinProb.lossPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[9.5px] font-mono-tabular leading-none">
                          <span className="font-bold text-[#F2D07D]">
                            Win {matchWinProb.winPct}%
                          </span>
                          <span className="text-zinc-300 font-medium">
                            Draw {matchWinProb.drawPct}%
                          </span>
                          <span className="font-bold text-rose-300">
                            Loss {matchWinProb.lossPct}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 shrink-0">
                    {/* Fixed-Height Opponent Strip */}
                    <div className="h-[48px] flex items-center justify-between gap-2 px-3 rounded-2xl obsidian-glass-card overflow-hidden">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 h-[18px]">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              topColor === 'w' ? 'bg-[#F3EEE4] shadow-sm' : 'bg-zinc-900 ring-1 ring-black/80'
                            }`}
                          />
                          <span className="text-xs font-bold text-white truncate">
                            {gameMode === 'passplay' ? 'Player Two' : opponent.name}
                          </span>
                          <span className="text-xs font-mono-tabular font-medium text-zinc-300 shrink-0">
                            {gameMode === 'passplay' ? '' : opponent.elo}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 pl-4.5 mt-0.5 h-[15px] overflow-hidden">
                          <span className="text-[11px] font-medium text-zinc-200 tracking-tight truncate">
                            {topCaptured.slice(0, 8).map((p) => PIECE_UNICODE[p]).join('')}
                          </span>
                          {topMatLead > 0 && (
                            <span className="text-[10px] font-mono-tabular font-bold text-[#EAD5A8] shrink-0">
                              +{topMatLead}
                            </span>
                          )}
                        </div>
                      </div>

                      {timeControl.minutes > 0 ? (
                        <div
                          className={`px-3.5 py-1.5 rounded-xl font-mono-tabular text-sm font-bold shrink-0 transition-colors duration-150 ${
                            currentTurn === topColor && !gameResult
                              ? 'bg-[#EAD5A8] text-[#09090B] shadow-[0_4px_14px_rgba(234,213,168,0.28)]'
                              : 'bg-black/60 text-zinc-300'
                          }`}
                        >
                          {formatClock(topColor === 'w' ? whiteTime : blackTime)}
                        </div>
                      ) : (
                        <span className="text-xs font-mono-tabular font-medium text-zinc-300 px-2 shrink-0">∞</span>
                      )}
                    </div>

                    {/* Fixed-Height Live Win/Draw/Loss % + Eval Momentum Sparkline */}
                    <div className="h-[34px] px-3 py-1 rounded-xl obsidian-glass-card flex items-center gap-2.5 overflow-hidden">
                      <div className="flex-1 min-w-0 flex flex-col justify-between h-full py-0.5">
                        <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
                          <div className="flex items-center gap-1.5 font-mono-tabular shrink-0">
                            <span className="font-bold text-[#F2D07D]">
                              {gameMode === 'passplay' ? 'White' : 'Win'} {matchWinProb.winPct}%
                            </span>
                            <span className="text-zinc-500">·</span>
                            <span className="font-medium text-zinc-300">
                              Draw {matchWinProb.drawPct}%
                            </span>
                            <span className="text-zinc-500">·</span>
                            <span className="font-bold text-rose-300">
                              {gameMode === 'passplay' ? 'Black' : 'Loss'} {matchWinProb.lossPct}%
                            </span>
                          </div>
                          <span className="font-medium text-[#DFC083] truncate text-right">
                            {botThinking
                              ? `${opponent.name}…`
                              : gameMode === 'teaching' || gameMode === 'timemachine'
                                ? coachNote
                                : openingName ?? formatEvalLabel(evalCp)}
                          </span>
                        </div>
                        <div className="h-[4px] w-full rounded-full overflow-hidden flex bg-black/75">
                          <div
                            className="h-full transition-[width] duration-200 ease-out"
                            style={{
                              width: `${matchWinProb.winPct}%`,
                              background: 'linear-gradient(90deg, #DFC083 0%, #F7E5B4 100%)',
                            }}
                          />
                          <div
                            className="h-full bg-zinc-400/70 transition-[width] duration-200 ease-out"
                            style={{ width: `${matchWinProb.drawPct}%` }}
                          />
                          <div
                            className="h-full bg-rose-500/80 transition-[width] duration-200 ease-out"
                            style={{ width: `${matchWinProb.lossPct}%` }}
                          />
                        </div>
                      </div>
                      {/* Live Eval Momentum Wave Sparkline */}
                      <svg
                        viewBox="0 0 60 22"
                        className="w-[54px] h-[22px] shrink-0 bg-black/45 rounded-md overflow-hidden"
                        aria-label="Evaluation momentum wave"
                      >
                        <line x1="0" y1="11" x2="60" y2="11" stroke="rgba(255,255,255,0.16)" strokeWidth="0.6" />
                        <polyline
                          fill="none"
                          stroke="#F2D07D"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={(evalHistory.length >= 2 ? evalHistory : [evalCp, evalCp])
                            .map((cp, idx, arr) => {
                              const adj = playerColor === 'w' ? cp : -cp;
                              const clamped = Math.max(-700, Math.min(700, adj));
                              const x = (idx / Math.max(1, arr.length - 1)) * 60;
                              const y = 11 - (clamped / 700) * 9.2;
                              return `${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ')}
                        />
                      </svg>
                    </div>
                  </div>
                )}

                {/* Gauntlet Active Perks Bar */}
                {gameMode === 'gauntlet' && gauntletState.perks.length > 0 && (
                  <div className="h-[28px] shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {gauntletState.perks.includes('twin_knight') && (
                      <button
                        type="button"
                        disabled={perkUsage.twinKnightUsed || Boolean(gameResult)}
                        onClick={() => setTwinKnightArmed((a) => !a)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 flex items-center gap-1 transition-colors duration-150 ${
                          perkUsage.twinKnightUsed
                            ? 'bg-black/40 text-zinc-500'
                            : twinKnightArmed
                              ? 'bg-[#EAD5A8] text-[#09090B]'
                              : 'bg-black/70 text-white'
                        }`}
                      >
                        <Swords className="w-3 h-3" />
                        <span>
                          {perkUsage.twinKnightUsed
                            ? 'Twin Knight Used'
                            : twinKnightArmed
                              ? 'Knight Double Armed'
                              : 'Arm Twin Knight'}
                        </span>
                      </button>
                    )}
                    {gauntletState.perks.includes('rank7_ascension') && (
                      <button
                        type="button"
                        disabled={perkUsage.rank7Used || Boolean(gameResult)}
                        onClick={handleRank7Ascension}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 flex items-center gap-1 transition-colors duration-150 ${
                          perkUsage.rank7Used
                            ? 'bg-black/40 text-zinc-500'
                            : 'bg-black/70 text-white hover:bg-[#EAD5A8] hover:text-[#09090B]'
                        }`}
                      >
                        <Crown className="w-3 h-3" />
                        <span>{perkUsage.rank7Used ? 'Ascension Used' : 'Crown Rank-7 Pawn'}</span>
                      </button>
                    )}
                    {gauntletState.perks.includes('undo_shield') && (
                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-black/70 text-zinc-200 shrink-0 flex items-center gap-1">
                        <Shield className="w-3 h-3" />
                        <span>{perkUsage.undoShieldUsed ? 'Shield Used' : 'Undo Shield Ready'}</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Central Bolted 1:1 Luxury Marble Chessboard (Locked Viewport Geometry — Zero Shift) */}
                <div className="flex-1 min-h-0 w-full flex items-center justify-center">
                  <div
                    style={{
                      width:
                        gameMode === 'openinglab'
                          ? 'min(100%, 408px, calc(100dvh - 294px))'
                          : gameMode === 'gauntlet' && gauntletState.perks.length > 0
                            ? 'min(100%, 408px, calc(100dvh - 296px))'
                            : 'min(100%, 408px, calc(100dvh - 266px))',
                    }}
                    className="flex items-stretch gap-2 relative shrink-0"
                  >
                    {(settings.teachingEnabled ||
                      gameMode === 'teaching' ||
                      gameMode === 'timemachine' ||
                      gameMode === 'openinglab') && (
                      <div
                        className="w-1.5 rounded-full bg-black/80 overflow-hidden flex flex-col justify-end shrink-0 my-1"
                        aria-label={`Position evaluation ${formatEvalLabel(evalCp)}`}
                      >
                        <div
                          className="w-full rounded-full transition-[height] duration-200 ease-out"
                          style={{
                            height: `${playerColor === 'w' ? whiteEvalPct : 100 - whiteEvalPct}%`,
                            background: 'linear-gradient(180deg, #F6ECD4 0%, #DFC083 100%)',
                          }}
                        />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <Board2D
                        fen={fen}
                        orientation={gameMode === 'passplay' ? 'w' : playerColor}
                        pieceStyle={settings.pieceStyle}
                        luxuryFinish={settings.luxuryFinish}
                        showCoordinates={settings.showCoordinates}
                        interactive={!gameResult && !botThinking}
                        allowPremove={gameMode !== 'passplay' && gameMode !== 'openinglab' && !gameResult}
                        premove={premove}
                        onSetPremove={handleSetPremove}
                        moveStamp={moveStamp}
                        shakeTrigger={shakeTrigger}
                        tensionMode={
                          gameResult?.result === 'win'
                            ? 'win'
                            : moveStamp?.badge === '!!'
                              ? 'brilliancy'
                              : chessRef.current.inCheck() && currentTurn === playerColor
                                ? 'check'
                                : timeControl.minutes > 0 &&
                                    !gameResult &&
                                    (playerColor === 'w' ? whiteTime : blackTime) <= 30
                                  ? 'clock'
                                  : 'none'
                        }
                        autoQueen={settings.autoQueen}
                        lastMove={lastMove}
                        hint={hint}
                        goldenRoute={openingGuideState.goldenRoute}
                        fogVisibleSquares={fogVisibleSquares}
                        blindfoldStage={blindfoldStage}
                        bountySquare={bountySquare}
                        xrayData={xrayData}
                        kothHighlight={gameMode === 'koth'}
                        onMove={handlePlayerMove}
                        onSelectSquare={handleBoardSquareSelect}
                      />
                    </div>
                  </div>
                </div>

                {/* Fixed-Height Player Strip */}
                <div className="h-[48px] shrink-0 flex items-center justify-between gap-2 px-3 rounded-2xl obsidian-glass-card overflow-hidden">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 h-[18px]">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          bottomColor === 'w' ? 'bg-[#F3EEE4] shadow-sm' : 'bg-zinc-900 ring-1 ring-black/80'
                        }`}
                      />
                      <span className="text-xs font-bold text-white truncate">
                        {gameMode === 'passplay' ? 'Player One' : 'You'}
                      </span>
                      <span className="text-xs font-mono-tabular font-medium text-zinc-300 shrink-0">{stats.elo}</span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-4.5 mt-0.5 h-[15px] overflow-hidden">
                      <span className="text-[11px] font-medium text-zinc-200 tracking-tight truncate">
                        {bottomCaptured.slice(0, 8).map((p) => PIECE_UNICODE[p]).join('')}
                      </span>
                      {bottomMatLead > 0 && (
                        <span className="text-[10px] font-mono-tabular font-bold text-[#EAD5A8] shrink-0">
                          +{bottomMatLead}
                        </span>
                      )}
                    </div>
                  </div>

                  {timeControl.minutes > 0 ? (
                    <div
                      className={`px-3.5 py-1.5 rounded-xl font-mono-tabular text-sm font-bold shrink-0 transition-colors duration-150 ${
                        currentTurn === bottomColor && !gameResult
                          ? 'bg-[#EAD5A8] text-[#09090B] shadow-[0_4px_14px_rgba(234,213,168,0.28)]'
                          : 'bg-black/60 text-zinc-300'
                      }`}
                    >
                      {formatClock(bottomColor === 'w' ? whiteTime : blackTime)}
                    </div>
                  ) : (
                    <span className="text-xs font-mono-tabular font-medium text-zinc-300 px-2 shrink-0">∞</span>
                  )}
                </div>

                {/* Fixed-Height Match Action Dock */}
                <div className="grid grid-cols-4 gap-1.5 shrink-0 pb-0.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={
                      Boolean(gameResult) || botThinking || chessRef.current.history().length === 0
                    }
                    className="h-11 rounded-xl obsidian-glass-card text-[11px] font-bold text-white hover:bg-[#EAD5A8] hover:text-[#09090B] disabled:opacity-35 flex items-center justify-center gap-1 transition-colors"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleHint}
                    disabled={Boolean(gameResult) || botThinking}
                    className="h-11 rounded-xl obsidian-glass-card text-[11px] font-bold text-white hover:bg-[#EAD5A8] hover:text-[#09090B] disabled:opacity-35 flex items-center justify-center gap-1 transition-colors"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>Hint</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                      updateSettings({ xrayEnabled: !settings.xrayEnabled });
                    }}
                    className={`h-11 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                      settings.xrayEnabled
                        ? 'bg-[#EAD5A8] text-[#09090B] shadow-md'
                        : 'obsidian-glass-card text-white hover:bg-[#EAD5A8] hover:text-[#09090B]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>X-Ray</span>
                  </button>

                  {gameMode === 'openinglab' ? (
                    <button
                      type="button"
                      onClick={() => switchOpeningInGame(activeOpeningId)}
                      disabled={botThinking}
                      className="h-11 rounded-xl obsidian-glass-card text-[11px] font-bold text-white hover:bg-[#EAD5A8] hover:text-[#09090B] disabled:opacity-35 flex items-center justify-center gap-1 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResign}
                      disabled={
                        Boolean(gameResult) ||
                        (chessRef.current.history().length === 0 && playerMovesRef.current === 0)
                      }
                      className="h-11 rounded-xl obsidian-glass-card text-[11px] font-bold text-white hover:bg-[#EAD5A8] hover:text-[#09090B] disabled:opacity-35 flex items-center justify-center gap-1 transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Resign</span>
                    </button>
                  )}
                </div>
              </main>
            </motion.div>
          )}

          {/* 3. LEARNING VIEW */}
          {view === 'learn' && (
            <motion.div
              key="learn"
              initial={{ opacity: 0, y: 8, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994, transition: { duration: 0.11, ease: [0.4, 0, 1, 1] } }}
              transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="flex flex-col h-full overflow-hidden gpu-layer"
            >
              <LearnView
                pieceStyle={settings.pieceStyle}
                luxuryFinish={settings.luxuryFinish}
                showCoordinates={settings.showCoordinates}
                hapticsEnabled={settings.hapticsEnabled}
                soundEnabled={settings.soundEnabled}
                puzzleElo={stats.puzzleElo}
                puzzlesSolved={stats.puzzlesSolved}
                puzzleStreak={stats.puzzleStreak}
                rushBestScore={stats.rushBestScore ?? 0}
                survivalBestScore={stats.survivalBestScore ?? 0}
                dailyHistory={stats.dailyHistory ?? []}
                completedLessons={stats.completedLessons}
                completedMasterclasses={stats.completedMasterclasses ?? []}
                completedTraps={stats.completedTraps ?? []}
                completedEndgameBosses={stats.completedEndgameBosses ?? []}
                visualizationSolved={stats.visualizationSolved ?? 0}
                blunderDeck={blunderDeck}
                clearedBlunderKeys={stats.clearedBlunderKeys ?? []}
                weaknessReport={weaknessReport}
                initialFocus={learnFocus}
                onBlunderCleared={(key) => {
                  setStats((prev) => {
                    const prevKeys = prev.clearedBlunderKeys ?? [];
                    if (prevKeys.includes(key)) return prev;
                    const nextKeys = [...prevKeys, key];
                    const earnedHunter =
                      nextKeys.length >= 10 && !(prev.medals ?? []).includes('blunder_hunter');
                    const updated: PlayerStats = {
                      ...prev,
                      clearedBlunderKeys: nextKeys,
                      medals: earnedHunter
                        ? [...(prev.medals ?? []), 'blunder_hunter']
                        : prev.medals ?? [],
                      activityDays: appendActivityDay(prev.activityDays),
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onSurvivalFinished={(score) => {
                  setStats((prev) => {
                    const updated: PlayerStats = {
                      ...prev,
                      survivalBestScore: Math.max(prev.survivalBestScore ?? 0, score),
                      activityDays: appendActivityDay(prev.activityDays),
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onPuzzleResult={(solved, rating) => {
                  setStats((prev) => {
                    const delta = calculateEloDelta(
                      prev.puzzleElo,
                      rating,
                      solved ? 1 : 0,
                      prev.puzzlesSolved
                    );
                    const updated: PlayerStats = {
                      ...prev,
                      puzzleElo: Math.max(400, prev.puzzleElo + delta),
                      puzzlesSolved: prev.puzzlesSolved + (solved ? 1 : 0),
                      puzzleStreak: solved ? prev.puzzleStreak + 1 : 0,
                      activityDays: solved ? appendActivityDay(prev.activityDays) : prev.activityDays,
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onRushFinished={(score) => {
                  setStats((prev) => {
                    const updated: PlayerStats = {
                      ...prev,
                      rushBestScore: Math.max(prev.rushBestScore ?? 0, score),
                      activityDays: appendActivityDay(prev.activityDays),
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onDailyCompleted={(record) => {
                  setStats((prev) => {
                    const history = (prev.dailyHistory ?? []).filter(
                      (d) => d.dateKey !== record.dateKey
                    );
                    const updated: PlayerStats = {
                      ...prev,
                      dailyHistory: [record, ...history].slice(0, 30),
                      activityDays: appendActivityDay(prev.activityDays),
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onLessonCompleted={(lessonId) => {
                  setStats((prev) => {
                    if (prev.completedLessons.includes(lessonId)) return prev;
                    const updated: PlayerStats = {
                      ...prev,
                      completedLessons: [...prev.completedLessons, lessonId],
                      activityDays: appendActivityDay(prev.activityDays),
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onMasterclassCompleted={(studyId) => {
                  setStats((prev) => {
                    const current = prev.completedMasterclasses ?? [];
                    if (current.includes(studyId)) return prev;
                    const updated: PlayerStats = {
                      ...prev,
                      completedMasterclasses: [...current, studyId],
                      activityDays: appendActivityDay(prev.activityDays),
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onTrapCompleted={(trapId) => {
                  setStats((prev) => {
                    const current = prev.completedTraps ?? [];
                    if (current.includes(trapId)) return prev;
                    const updated: PlayerStats = {
                      ...prev,
                      completedTraps: [...current, trapId],
                      activityDays: appendActivityDay(prev.activityDays),
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onVisualizationSolved={() => {
                  setStats((prev) => {
                    const updated: PlayerStats = {
                      ...prev,
                      visualizationSolved: (prev.visualizationSolved ?? 0) + 1,
                      activityDays: appendActivityDay(prev.activityDays),
                    };
                    saveStats(updated);
                    return updated;
                  });
                }}
                onStartEndgameBoss={(boss) => {
                  const bossBot: BotOpponent = {
                    id: boss.id,
                    name: boss.opponentName,
                    title: boss.subtitle,
                    elo: boss.opponentElo,
                    style: 'Endgame Technician',
                    description: boss.briefing,
                    skillTier: boss.level,
                    depth: boss.opponentElo >= 1800 ? 4 : 3,
                    blunderRate: boss.opponentElo >= 1700 ? 0.02 : 0.08,
                    bookDepth: 0,
                  };
                  startNewMatch({
                    mode: 'endgameboss',
                    opponent: bossBot,
                    timeControl,
                    playerColor: boss.playerColor,
                    initialFen: boss.fen,
                    briefing: `${boss.title} (Par ${boss.parMoves} moves) — ${boss.briefing}`,
                    endgameBoss: boss,
                  });
                }}
                onBack={() => setView('dashboard')}
              />
            </motion.div>
          )}

          {/* 4. STATS & MISTAKES VIEW */}
          {view === 'stats' && (
            <motion.div
              key="stats"
              initial={{ opacity: 0, y: 8, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994, transition: { duration: 0.11, ease: [0.4, 0, 1, 1] } }}
              transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="flex flex-col h-full overflow-hidden gpu-layer"
            >
              <StatsView
                stats={stats}
                brainProfile={brainProfile}
                weaknessReport={weaknessReport}
                chessDNA={chessDNA}
                matches={matches}
                savedGames={savedGames}
                pieceStyle={settings.pieceStyle}
                luxuryFinish={settings.luxuryFinish}
                onAnalyzeMatch={(match, initialPly) => setAnalyzingState({ match, initialPly })}
                onResumeSavedGame={handleResumeSavedGame}
                onDeleteSavedGame={handleDeleteSavedGame}
                onStartSpecialTeaching={(lessonId) => {
                  triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                  setLearnFocus({
                    tab: 'weakness',
                    lessonId,
                    nonce: Date.now(),
                  });
                  setView('learn');
                }}
                onDuelShadowClone={() => {
                  startNewMatch({
                    mode: 'shadowclone',
                    opponent: chessDNA.shadowBot,
                    timeControl,
                    playerColor: 'w',
                    briefing: `Shadow Clone Duel (${chessDNA.archetype}) · Adaptive twin mirroring your ${chessDNA.legendName} DNA.`,
                  });
                }}
                onRescueMistake={(payload) => {
                  const opp =
                    BOT_OPPONENTS.find((b) => b.name === payload.opponentName) ??
                    matchOpponentByElo(payload.opponentElo);
                  startNewMatch({
                    mode: 'timemachine',
                    opponent: opp,
                    timeControl,
                    playerColor: payload.playerColor,
                    initialFen: payload.fen,
                    briefing: `Rescue Mission: Earlier you played ${payload.mistakeSan}. Try ${payload.betterSan} or hold from here.`,
                  });
                }}
                onBack={() => setView('dashboard')}
              />
            </motion.div>
          )}

          {/* 5. SETTINGS & PIECE STYLES VIEW */}
          {view === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 8, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994, transition: { duration: 0.11, ease: [0.4, 0, 1, 1] } }}
              transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="flex flex-col h-full overflow-hidden gpu-layer"
            >
              <StylesSheet
                settings={settings}
                stats={stats}
                onUpdateSettings={updateSettings}
                onResetAllData={() => {
                  const clean = resetAllOfflineData();
                  activeSavedGameIdRef.current = null;
                  setStats(clean.stats);
                  setMatches(clean.matches);
                  setSavedGames(clean.savedGames);
                }}
                onBack={() => setView('dashboard')}
              />
            </motion.div>
          )}
          </AnimatePresence>

        {/* Smooth Post-Game Analysis Overlay */}
        <AnimatePresence>
          {analyzingState && (
            <motion.div
              key="analysis-overlay"
              initial={{ opacity: 0, y: 14, scale: 0.988 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.988, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } }}
              transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 z-45 bg-black/45 backdrop-blur-[3px] flex flex-col overflow-hidden gpu-layer"
            >
              <AnalysisView
                match={analyzingState.match}
                initialPly={analyzingState.initialPly}
                pieceStyle={settings.pieceStyle}
                luxuryFinish={settings.luxuryFinish}
                showCoordinates={settings.showCoordinates}
                onBack={() => setAnalyzingState(null)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Gauntlet Perk Draft Overlay (After winning Stage 1-4) */}
        <AnimatePresence>
          {gameResult &&
            view === 'play' &&
            gameMode === 'gauntlet' &&
            gameResult.result === 'win' &&
            gauntletState.active &&
            gauntletDraftOptions && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="absolute inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-5"
              >
                <motion.div
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 12, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-[360px] obsidian-glass-card rounded-3xl p-5 space-y-4"
                >
                  <div className="text-center">
                    <p className="text-[10px] uppercase tracking-[0.18em] font-black text-zinc-300">
                      Stage {gauntletState.stage}/{gauntletState.totalStages} Cleared
                    </p>
                    <h3 className="font-display text-2xl font-black text-white mt-1">Draft Tactical Perk</h3>
                    <p className="text-xs font-extrabold text-zinc-300 mt-1">
                      Select one ability to carry into Stage {gauntletState.stage + 1}.
                    </p>
                  </div>

                  <div className="space-y-2">
                    {gauntletDraftOptions.map((perk) => (
                      <button
                        key={perk.id}
                        type="button"
                        onClick={() => handlePickGauntletPerk(perk)}
                        className="w-full p-3.5 rounded-2xl bg-black/60 hover:bg-white hover:text-black group text-left active:scale-[0.985] transition-transform transition-colors duration-150"
                      >
                        <span className="block text-xs font-black">{perk.name}</span>
                        <span className="block text-[11px] font-extrabold text-zinc-300 group-hover:text-zinc-700 mt-0.5 leading-snug">
                          {perk.description}
                        </span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              </motion.div>
            )}
        </AnimatePresence>

        {/* End-of-Game Summary Overlay */}
        <AnimatePresence>
          {gameResult && view === 'play' && !gauntletDraftOptions && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="absolute inset-0 z-40 bg-black/68 backdrop-blur-[3px] flex items-center justify-center p-5"
            >
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-[340px] obsidian-glass-card rounded-3xl p-5 text-center space-y-4"
              >
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] font-black text-zinc-300">
                    {gameMode === 'openinglab'
                      ? `Opening Practice · ${activeOpening.name}`
                      : gameMode === 'gauntlet' &&
                          gameResult.result === 'win' &&
                          gauntletState.stage >= gauntletState.totalStages
                        ? 'Gauntlet Conquered'
                        : gameMode === 'ranked'
                          ? 'Brain-Matched Complete'
                          : 'Match Complete'}
                  </p>
                  <h3 className="font-display text-3xl font-black text-white mt-1">
                    {gameResult.result === 'win'
                      ? 'Victory'
                      : gameResult.result === 'draw'
                        ? 'Draw'
                        : 'Defeat'}
                  </h3>
                  <p className="text-xs font-extrabold text-zinc-300 mt-1">{gameResult.reason}</p>
                </div>

                <div className="grid grid-cols-2 gap-2 py-3">
                  <div>
                    <p className="text-[11px] font-extrabold text-zinc-300">
                      {gameMode === 'openinglab' ? 'Mode' : 'Rating'}
                    </p>
                    <p className="text-base font-mono-tabular font-black text-white">
                      {gameMode === 'openinglab' ? (
                        <span className="text-[#EAD5A8]">Learning</span>
                      ) : (
                        <>
                          {stats.elo}{' '}
                          {gameResult.eloDelta !== 0 && (
                            <span className="text-xs font-extrabold text-zinc-300">
                              ({gameResult.eloDelta >= 0 ? `+${gameResult.eloDelta}` : gameResult.eloDelta})
                            </span>
                          )}
                        </>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-zinc-300">Accuracy</p>
                    <p className="text-base font-mono-tabular font-black text-white">
                      {gameResult.analysisPending ? '…' : `${gameResult.record.accuracy}%`}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {/* Knockout Cup Next Round */}
                  {gameResult.result === 'win' && gameMode === 'cup' && cupState.active && cupState.round < 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextRound = (cupState.round + 1) as 2 | 3;
                        const nextOppId = cupState.opponentIds[nextRound - 1];
                        const nextOpp = BOT_OPPONENTS.find((b) => b.id === nextOppId) ?? opponent;
                        startNewMatch({
                          mode: 'cup',
                          opponent: nextOpp,
                          timeControl,
                          playerColor,
                          preserveCup: {
                            ...cupState,
                            round: nextRound,
                            defeatedCount: cupState.defeatedCount + 1,
                          },
                          briefing: `Knockout Cup ${nextRound === 2 ? 'Semifinal' : 'Grand Final'} vs ${nextOpp.name} (${nextOpp.elo})`,
                        });
                      }}
                      className="w-full h-11 rounded-2xl platinum-cta text-xs font-black flex items-center justify-center gap-1.5 hover:brightness-95 active:scale-[0.985] transition-transform"
                    >
                      <Trophy className="w-4 h-4" />
                      <span>
                        Advance to {cupState.round === 1 ? 'Semifinal' : 'Grand Final'}
                      </span>
                    </button>
                  )}

                  {/* Bullet Ladder Escalation */}
                  {gameResult.result === 'win' && gameMode === 'ladder' && nextMasterOpponent && (
                    <button
                      type="button"
                      onClick={() =>
                        startNewMatch({
                          mode: 'ladder',
                          opponent: nextMasterOpponent,
                          timeControl,
                          playerColor,
                          preserveLadderWins: ladderWins,
                          briefing: `Bullet Ladder Rung ${ladderWins + 1} vs ${nextMasterOpponent.name} (${nextMasterOpponent.elo})`,
                        })
                      }
                      className="w-full h-11 rounded-2xl platinum-cta text-xs font-black flex items-center justify-center gap-1.5 hover:brightness-95 active:scale-[0.985] transition-transform"
                    >
                      <Zap className="w-4 h-4" />
                      <span>Next Rung · {nextMasterOpponent.name} ({nextMasterOpponent.elo})</span>
                    </button>
                  )}

                  {gameResult.result === 'win' &&
                    nextMasterOpponent &&
                    gameMode !== 'passplay' &&
                    gameMode !== 'openinglab' &&
                    gameMode !== 'cup' &&
                    gameMode !== 'ladder' && (
                      <button
                        type="button"
                        onClick={() =>
                          startNewMatch({
                            mode: gameMode === 'ranked' ? 'ranked' : 'casual',
                            opponent: nextMasterOpponent,
                            timeControl,
                            playerColor,
                          })
                        }
                        className="w-full h-11 rounded-2xl platinum-cta text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-95 active:scale-[0.985] transition-transform transition-all duration-150"
                      >
                        <span>Challenge {nextMasterOpponent.name} ({nextMasterOpponent.elo})</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => setAnalyzingState({ match: gameResult.record })}
                    className={`w-full h-11 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.985] transition-transform transition-all duration-150 ${
                      gameResult.result === 'win' &&
                      nextMasterOpponent &&
                      gameMode !== 'passplay' &&
                      gameMode !== 'openinglab'
                        ? 'obsidian-cta'
                        : 'platinum-cta hover:brightness-95'
                    }`}
                  >
                    <span>Analyze Match & Lessons</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        startNewMatch({
                          mode: gameMode,
                          opponent: gameMode === 'ranked' ? matchOpponentByElo(stats.elo) : opponent,
                          timeControl,
                          playerColor,
                          initialFen: lastCustomInitialFenRef.current,
                          openingId: gameMode === 'openinglab' ? activeOpeningId : undefined,
                        })
                      }
                      className="h-10 rounded-xl bg-black/60 text-xs font-bold text-white hover:bg-[#EAD5A8] hover:text-[#09090B] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform transition-colors duration-150"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{gameMode === 'openinglab' ? 'Practice Again' : 'Rematch'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGameResult(null);
                        setView('dashboard');
                      }}
                      className="h-10 rounded-xl bg-black/60 text-xs font-bold text-zinc-200 hover:text-white active:scale-[0.98] transition-transform transition-colors duration-150"
                    >
                      Dashboard
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        <CareerPassportModal
          open={passportOpen}
          stats={stats}
          brainProfile={brainProfile}
          chessDNA={chessDNA}
          luxuryFinish={settings.luxuryFinish}
          onSelectFinish={(id) => {
            triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
            updateSettings({ luxuryFinish: id });
          }}
          onClose={() => setPassportOpen(false)}
        />
        </div>
      </div>
    </div>
  );
}
