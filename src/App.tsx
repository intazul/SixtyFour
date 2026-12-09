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
  Box,
  Square as SquareIcon,
  Flag,
  Camera,
  Sparkles,
  Calendar,
  Flame,
  Shield,
  Crown,
  Eye,
} from 'lucide-react';
import {
  AppSettings,
  BlindfoldStage,
  BotOpponent,
  BrilliancyRecord,
  DailyCheckupRecord,
  EndgameBossTrial,
  GameMode,
  GauntletPerk,
  GauntletPerkId,
  GauntletState,
  HintInfo,
  MatchRecord,
  PieceColor,
  PieceType,
  PlayerStats,
  TimeControl,
} from './types/chess';
import { BOT_OPPONENTS, TIME_CONTROLS, matchOpponentByElo } from './data/opponents';
import { getDailyPuzzle } from './data/puzzles';
import { GAUNTLET_PERKS } from './data/skins';
import {
  analyzeFullGame,
  chooseBotMove,
  computeXRayThreats,
  detectBrilliancy,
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
  loadSettings,
  loadStats,
  resetAllOfflineData,
  saveMatches,
  saveSettings,
  saveStats,
} from './utils/storage';
import { computeBrainProfile } from './utils/brainScore';
import { analyzePlayerWeaknesses } from './utils/weaknessAnalysis';
import { computeChessDNA } from './utils/chessDNA';
import { triggerHaptic } from './utils/haptics';
import { HexagonRadar } from './components/HexagonRadar';
import { Board2D } from './components/Board2D';
import { Board3D } from './components/Board3D';
import { MatchmakingModal } from './components/MatchmakingModal';
import { AnalysisView } from './components/AnalysisView';
import { LearnInitialFocus, LearnView } from './components/LearnView';
import { StatsView } from './components/StatsView';
import { StylesSheet } from './components/StylesSheet';

type AppView = 'dashboard' | 'play' | 'learn' | 'stats' | 'settings';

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

  const [view, setView] = useState<AppView>('dashboard');
  const [learnFocus, setLearnFocus] = useState<LearnInitialFocus | null>(null);
  const [analyzingState, setAnalyzingState] = useState<{
    match: MatchRecord;
    initialPly?: number;
  } | null>(null);
  const [matchModalOpen, setMatchModalOpen] = useState(false);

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

  const [gameResult, setGameResult] = useState<{
    result: 'win' | 'loss' | 'draw';
    reason: string;
    eloDelta: number;
    record: MatchRecord;
  } | null>(null);

  const botTimeoutRef = useRef<number | null>(null);
  const botWorkerRef = useRef<Worker | null>(null);
  const workerReqIdRef = useRef<number>(0);
  const gameIdRef = useRef<number>(1);
  const playerMovesRef = useRef<number>(0);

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
      setBotThinking(false);

      const pgn = chessRef.current.pgn();
      const plyCount = Math.max(chessRef.current.history().length, playerMovesRef.current * 2);
      const { moves, playerAccuracy } = pgn
        ? analyzeFullGame(pgn, playerColor)
        : { moves: [], playerAccuracy: 86 };

      const countsForRating =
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

      const newElo = Math.max(100, stats.elo + eloDelta);
      const record: MatchRecord = {
        id: `match-${Date.now()}`,
        dateIso: new Date().toISOString(),
        mode: gameMode,
        playerColor,
        opponentName: gameMode === 'passplay' ? 'Local Challenger' : opponent.name,
        opponentElo: gameMode === 'passplay' ? stats.elo : opponent.elo,
        result,
        resultReason: reason,
        eloBefore: stats.elo,
        eloAfter: newElo,
        eloDelta,
        timeControlLabel: timeControl.label,
        movesCount: Math.ceil(plyCount / 2),
        accuracy: playerAccuracy,
        pgn,
        analysis: moves,
      };

      setGameResult({ result, reason, eloDelta, record });
      triggerHaptic(result === 'win' ? 'win' : 'check', settings.hapticsEnabled, settings.soundEnabled);

      // Gauntlet progression
      if (gameMode === 'gauntlet' && gauntletState.active && result === 'win') {
        if (gauntletState.stage < gauntletState.totalStages) {
          const unowned = GAUNTLET_PERKS.filter((p) => !gauntletState.perks.includes(p.id));
          const pool = unowned.length >= 3 ? unowned : GAUNTLET_PERKS;
          const picks = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
          setGauntletDraftOptions(picks);
        }
      }

      if (plyCount >= 2) {
        setStats((prev) => {
          const nextGames = prev.gamesPlayed + 1;
          const nextStreak = result === 'win' ? prev.currentStreak + 1 : 0;
          const nextAvgAcc =
            prev.gamesPlayed === 0
              ? playerAccuracy
              : Math.round((prev.averageAccuracy * prev.gamesPlayed + playerAccuracy) / nextGames);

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
            completedEndgameBosses: nextBosses,
          };
          saveStats(updated);
          return updated;
        });

        setMatches((prev) => {
          const updated = [record, ...prev];
          saveMatches(updated);
          return updated;
        });
      }
    },
    [
      gameMode,
      gauntletState.active,
      gauntletState.perks,
      gauntletState.stage,
      gauntletState.totalStages,
      opponent,
      playerColor,
      settings.hapticsEnabled,
      settings.soundEnabled,
      stats.elo,
      stats.gamesPlayed,
      timeControl.label,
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

      // Live Brilliancy (!!) Detection on Player Moves
      if (!isBotMove) {
        const br = detectBrilliancy(move.before, move, newEval);
        if (br.isBrilliancy) {
          triggerHaptic('brilliancy', settings.hapticsEnabled, settings.soundEnabled);
          triggerBanner(`!! ${br.title}`);
          specialCuePlayed = true;
          const record: BrilliancyRecord = {
            id: `br-${Date.now()}`,
            dateIso: new Date().toISOString(),
            san: move.san,
            from: move.from,
            to: move.to,
            fenBefore: move.before,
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
      gameMode,
      opponent.name,
      playerColor,
      plyCounter,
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
      if (botMove) {
        try {
          const played = activeChess.move(botMove);
          if (played) {
            applyMoveToBoard(played, true);
          }
        } catch {
          // Ignore stale move
        }
      }
      setBotThinking(false);
    },
    [applyMoveToBoard, playerColor]
  );

  const scheduleBotTurn = useCallback(() => {
    if (gameMode === 'passplay' || gameResult) return;
    const c = chessRef.current;
    if (c.isGameOver() || c.turn() === playerColor) return;

    const currentGameId = gameIdRef.current;
    setBotThinking(true);
    const delay = 175 + Math.floor(Math.random() * 45);

    botTimeoutRef.current = window.setTimeout(() => {
      if (gameIdRef.current !== currentGameId) return;
      const activeChess = chessRef.current;
      if (activeChess.isGameOver() || activeChess.turn() === playerColor) {
        setBotThinking(false);
        return;
      }

      const fenSnap = activeChess.fen();
      const plySnap = activeChess.history().length;

      if (typeof Worker !== 'undefined') {
        try {
          if (!botWorkerRef.current) {
            botWorkerRef.current = new Worker(new URL('./engine/botWorker.ts', import.meta.url), {
              type: 'module',
            });
          }
          const worker = botWorkerRef.current;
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
  }, [finishBotTurnMove, gameMode, gameResult, opponent, playerColor]);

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

  const startNewMatch = useCallback(
    (config: {
      mode: GameMode;
      opponent: BotOpponent;
      timeControl: TimeControl;
      playerColor: PieceColor;
      initialFen?: string;
      briefing?: string;
      preserveGauntlet?: GauntletState;
      endgameBoss?: EndgameBossTrial;
    }) => {
      if (botTimeoutRef.current) {
        clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      gameIdRef.current += 1;
      playerMovesRef.current = 0;
      threeChecksRef.current = { w: 0, b: 0 };
      setThreeChecks({ w: 0, b: 0 });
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
      setPerkUsage({
        undoShieldUsed: false,
        twinKnightUsed: false,
        rank7Used: false,
        ironKingUsed: false,
      });
      setTwinKnightArmed(false);

      const chess = new Chess();
      if (config.initialFen) {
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
      setTimeControl(config.timeControl);
      setPlayerColor(config.playerColor);

      const tempoBonus =
        config.mode === 'gauntlet' && gState.perks.includes('tempo_surge') ? 45 : 0;
      const baseSeconds = config.timeControl.minutes * 60;
      setWhiteTime(
        baseSeconds > 0 ? baseSeconds + (config.playerColor === 'w' ? tempoBonus : 0) : 0
      );
      setBlackTime(
        baseSeconds > 0 ? baseSeconds + (config.playerColor === 'b' ? tempoBonus : 0) : 0
      );

      // Bounty Hunt target selection
      if (config.mode === 'bounty') {
        const oppCol: PieceColor = config.playerColor === 'w' ? 'b' : 'w';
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
      setEvalCp(evaluateBoard(chess));
      setFlashBanner(null);

      setCoachNote(
        config.briefing
          ? config.briefing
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
      setMatchModalOpen(false);
      setAnalyzingState(null);
      setView('play');
      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
    },
    [settings.hapticsEnabled, settings.soundEnabled, stats.elo]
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
    setEvalCp(evaluateBoard(c));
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

  return (
    <div className="w-full h-[100dvh] bg-[#070709] flex justify-center overflow-hidden relative">
      {/* Obsidian Desktop Outer Backdrop Echo */}
      <img
        src="/assets/aistudio/c21f0c833ce9cb8ea6d9cb97bbf9a093_2376371e.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.55] brightness-[1.02] contrast-[1.15] blur-[4px] pointer-events-none select-none"
      />
      {/* Strict Portrait Monolith Container */}
      <div className="w-full max-w-[460px] h-full bg-[#070709] border-x border-white/15 flex flex-col overflow-hidden relative shadow-[0_28px_90px_rgba(0,0,0,0.65)]">
        {/* Transparent Obsidian King & Marble Chess Wallpaper */}
        <div className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden">
          <img
            src="/assets/aistudio/c21f0c833ce9cb8ea6d9cb97bbf9a093_2376371e.jpg"
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-center opacity-[0.84] brightness-[1.06] contrast-[1.12]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-black/5 to-black/28" />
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
              {/* Top Transparent Obsidian Header with Etched Brand & Beveled Icon Controls */}
              <header className="flex items-center justify-between shrink-0 -mx-5 px-5 pt-4 pb-3 game-topbar">
                <div className="min-w-0">
                  <span className="font-display text-[20px] font-black tracking-[0.06em] text-white leading-none block drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                    SixtyFour
                  </span>
                  <span className="text-[7.5px] uppercase tracking-[0.18em] text-zinc-200 font-extrabold truncate mt-1 block drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
                    {brainProfile.rankTitle} · {stats.elo} ELO
                  </span>
                </div>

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
                    className="h-11 px-2.5 rounded-xl bg-black/55 border border-white/25 backdrop-blur-md flex items-center justify-center gap-1 text-white hover:bg-white hover:text-black shadow-[0_6px_16px_rgba(0,0,0,0.45)] active:scale-[0.95] transition-transform transition-colors duration-150"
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
                    className="w-11 h-11 rounded-xl bg-black/55 border border-white/25 backdrop-blur-md flex items-center justify-center text-white hover:bg-white hover:text-black shadow-[0_6px_16px_rgba(0,0,0,0.45)] active:scale-[0.95] transition-transform transition-colors duration-150"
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
                    className="w-11 h-11 rounded-xl bg-black/55 border border-white/25 backdrop-blur-md flex items-center justify-center text-white hover:bg-white hover:text-black shadow-[0_6px_16px_rgba(0,0,0,0.45)] active:scale-[0.95] transition-transform transition-colors duration-150"
                  >
                    <Settings className="w-[18px] h-[18px]" />
                  </button>
                </div>
              </header>

              {/* Center Interactive Astrolabe Mastery Radar + Obsidian Telemetry Plaque */}
              <div className="my-auto py-2.5 flex flex-col items-center gap-2.5">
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

                <div className="w-full grid grid-cols-3 divide-x divide-white/14 obsidian-glass-card rounded-2xl py-2.5">
                  <div className="text-center px-2">
                    <span className="block text-[9.5px] uppercase tracking-[0.16em] text-zinc-300 font-extrabold">
                      Matches
                    </span>
                    <span className="block text-sm font-mono-tabular font-black text-white mt-0.5">
                      {stats.gamesPlayed}
                    </span>
                  </div>
                  <div className="text-center px-2">
                    <span className="block text-[9.5px] uppercase tracking-[0.16em] text-zinc-300 font-extrabold">
                      Accuracy
                    </span>
                    <span className="block text-sm font-mono-tabular font-black text-white mt-0.5">
                      {stats.gamesPlayed > 0 ? `${stats.averageAccuracy}%` : '—'}
                    </span>
                  </div>
                  <div className="text-center px-2">
                    <span className="block text-[9.5px] uppercase tracking-[0.16em] text-zinc-300 font-extrabold">
                      Puzzles
                    </span>
                    <span className="block text-sm font-mono-tabular font-black text-white mt-0.5">
                      {stats.puzzlesSolved}
                    </span>
                  </div>
                </div>
              </div>

              {/* Daily Offline Checkup & Nemesis Alert + Sculpted Command Deck */}
              <div className="space-y-2 shrink-0">
                <div className={`grid gap-2 ${activeNemesis ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                      setLearnFocus({ tab: 'daily', nonce: Date.now() });
                      setView('learn');
                    }}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl obsidian-glass-card hover:border-white/40 text-left active:scale-[0.985] transition-transform transition-colors duration-150"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="text-[9.5px] uppercase tracking-[0.14em] text-zinc-300 font-extrabold flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-white" />
                        <span>Daily Checkup</span>
                      </span>
                      <span className="block text-xs font-black text-white truncate mt-0.5">
                        {todayDailyRecord?.solved
                          ? `Graded ${todayDailyRecord.score.toFixed(2)}/10`
                          : todayDailyPuzzle.title}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono-tabular font-black text-white shrink-0">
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
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl obsidian-glass-card hover:bg-white hover:text-black group text-left active:scale-[0.985] transition-transform transition-colors duration-150"
                    >
                      <div className="min-w-0 pr-1">
                        <span className="text-[9.5px] uppercase tracking-[0.14em] text-zinc-300 group-hover:text-zinc-700 font-extrabold flex items-center gap-1">
                          <Flame className="w-3 h-3" />
                          <span>Nemesis ({activeNemesis.consecutiveLosses}L)</span>
                        </span>
                        <span className="block text-xs font-black truncate mt-0.5">
                          {activeNemesis.bot.name}
                        </span>
                      </div>
                      <span className="text-[11px] font-black shrink-0">Duel →</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                    setMatchModalOpen(true);
                  }}
                  className="w-full h-14 rounded-2xl platinum-cta font-black text-sm tracking-wide flex items-center justify-center gap-2.5 hover:brightness-95 active:scale-[0.985] transition-transform transition-all duration-150"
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
                  className="w-full h-12 rounded-2xl obsidian-cta font-black text-sm tracking-wide flex items-center justify-center gap-2.5 hover:border-white/45 active:scale-[0.985] transition-transform transition-colors duration-150"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>SixtyFour Academy</span>
                </button>
              </div>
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
                  {gameMode === 'gauntlet'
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

                <button
                  type="button"
                  onClick={() => setMatchModalOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-white text-black text-xs font-black hover:bg-zinc-200 active:scale-95 transition-transform transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  New
                </button>
              </header>

              {/* Brilliancy / Special Mode Toast */}
              <AnimatePresence>
                {flashBanner && (
                  <motion.div
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute top-[58px] left-4 right-4 z-30 bg-white text-black px-3.5 py-2 rounded-xl shadow-2xl border border-black/15 flex items-center justify-center gap-2 text-xs font-black"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{flashBanner}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <main className="flex-1 flex flex-col justify-between px-3.5 py-2 bg-black/30 overflow-y-auto no-scrollbar">
                {/* Opponent Strip */}
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl obsidian-glass-card">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full border ${
                          topColor === 'w' ? 'bg-white border-white' : 'bg-black border-white/60'
                        }`}
                      />
                      <span className="text-xs font-black text-white truncate">
                        {gameMode === 'passplay' ? 'Player Two' : opponent.name}
                      </span>
                      <span className="text-xs font-mono-tabular font-extrabold text-zinc-300">
                        {gameMode === 'passplay' ? '' : opponent.elo}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-4.5 mt-0.5 min-h-[16px]">
                      <span className="text-[11px] font-extrabold text-zinc-200 tracking-tight">
                        {topCaptured.slice(0, 8).map((p) => PIECE_UNICODE[p]).join('')}
                      </span>
                      {topMatLead > 0 && (
                        <span className="text-[10px] font-mono-tabular font-black text-white">
                          +{topMatLead}
                        </span>
                      )}
                    </div>
                  </div>

                  {timeControl.minutes > 0 ? (
                    <div
                      className={`px-3.5 py-1.5 rounded-xl font-mono-tabular text-sm font-black border transition-colors duration-150 ${
                        currentTurn === topColor && !gameResult
                          ? 'bg-white text-black border-white shadow-[0_4px_14px_rgba(255,255,255,0.22)]'
                          : 'bg-black/60 text-zinc-300 border-white/15'
                      }`}
                    >
                      {formatClock(topColor === 'w' ? whiteTime : blackTime)}
                    </div>
                  ) : (
                    <span className="text-xs font-mono-tabular font-extrabold text-zinc-300 px-2">∞</span>
                  )}
                </div>

                {/* Teaching Coach / Evaluation Strip */}
                {(settings.teachingEnabled || gameMode === 'teaching' || gameMode === 'timemachine') && (
                  <div className="my-0.5 px-3 py-1.5 rounded-xl bg-black/60 border border-white/14 space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-black overflow-hidden border border-white/25">
                        <div
                          className="h-full bg-white transition-[width] duration-200 ease-out"
                          style={{ width: `${whiteEvalPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono-tabular font-black text-white w-10 text-right">
                        {formatEvalLabel(evalCp)}
                      </span>
                    </div>
                    <p className="text-[11px] font-extrabold text-zinc-200 truncate">
                      {botThinking ? `${opponent.name} is calculating...` : coachNote}
                    </p>
                  </div>
                )}

                {/* Gauntlet Active Perks Bar */}
                {gameMode === 'gauntlet' && gauntletState.perks.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                    {gauntletState.perks.includes('twin_knight') && (
                      <button
                        type="button"
                        disabled={perkUsage.twinKnightUsed || Boolean(gameResult)}
                        onClick={() => setTwinKnightArmed((a) => !a)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black border shrink-0 flex items-center gap-1 transition-colors duration-150 ${
                          perkUsage.twinKnightUsed
                            ? 'bg-black/40 text-zinc-500 border-white/10'
                            : twinKnightArmed
                              ? 'bg-white text-black border-white'
                              : 'bg-black/70 text-white border-white/25'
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
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black border shrink-0 flex items-center gap-1 transition-colors duration-150 ${
                          perkUsage.rank7Used
                            ? 'bg-black/40 text-zinc-500 border-white/10'
                            : 'bg-black/70 text-white border-white/25 hover:bg-white hover:text-black'
                        }`}
                      >
                        <Crown className="w-3 h-3" />
                        <span>{perkUsage.rank7Used ? 'Ascension Used' : 'Crown Rank-7 Pawn'}</span>
                      </button>
                    )}
                    {gauntletState.perks.includes('undo_shield') && (
                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-black bg-black/70 border border-white/20 text-zinc-200 shrink-0 flex items-center gap-1">
                        <Shield className="w-3 h-3" />
                        <span>{perkUsage.undoShieldUsed ? 'Shield Used' : 'Undo Shield Ready'}</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Central 1:1 Luxury Marble Chessboard */}
                <div className="w-full max-w-[400px] mx-auto my-auto relative">
                  {settings.visualMode === '3d' ? (
                    <>
                      <Board3D
                        fen={fen}
                        orientation={gameMode === 'passplay' ? 'w' : playerColor}
                        pieceStyle={settings.pieceStyle}
                        luxuryFinish={settings.luxuryFinish}
                        cameraPreset={settings.cameraPreset}
                        interactive={!gameResult && !botThinking}
                        autoQueen={settings.autoQueen}
                        lastMove={lastMove}
                        hint={hint}
                        fogVisibleSquares={fogVisibleSquares}
                        blindfoldStage={blindfoldStage}
                        bountySquare={bountySquare}
                        xrayData={xrayData}
                        onMove={handlePlayerMove}
                        onSelectSquare={handleBoardSquareSelect}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                          const order = ['classic', 'low', 'overhead'] as const;
                          const next = order[(order.indexOf(settings.cameraPreset) + 1) % order.length];
                          updateSettings({ cameraPreset: next });
                        }}
                        aria-label="Cycle 3D camera angle"
                        className="absolute top-2.5 right-2.5 z-20 px-2.5 py-1.5 rounded-xl bg-black/75 border border-white/25 text-[11px] font-black text-white shadow-md flex items-center gap-1 active:scale-95 transition-transform duration-150"
                      >
                        <Camera className="w-3 h-3" />
                        <span className="capitalize">{settings.cameraPreset}</span>
                      </button>
                    </>
                  ) : (
                    <Board2D
                      fen={fen}
                      orientation={gameMode === 'passplay' ? 'w' : playerColor}
                      pieceStyle={settings.pieceStyle}
                      luxuryFinish={settings.luxuryFinish}
                      showCoordinates={settings.showCoordinates}
                      interactive={!gameResult && !botThinking}
                      autoQueen={settings.autoQueen}
                      lastMove={lastMove}
                      hint={hint}
                      fogVisibleSquares={fogVisibleSquares}
                      blindfoldStage={blindfoldStage}
                      bountySquare={bountySquare}
                      xrayData={xrayData}
                      kothHighlight={gameMode === 'koth'}
                      onMove={handlePlayerMove}
                      onSelectSquare={handleBoardSquareSelect}
                    />
                  )}
                </div>

                {/* Player Strip */}
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl obsidian-glass-card">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full border ${
                          bottomColor === 'w' ? 'bg-white border-white' : 'bg-black border-white/60'
                        }`}
                      />
                      <span className="text-xs font-black text-white truncate">
                        {gameMode === 'passplay' ? 'Player One' : 'You'}
                      </span>
                      <span className="text-xs font-mono-tabular font-extrabold text-zinc-300">{stats.elo}</span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-4.5 mt-0.5 min-h-[16px]">
                      <span className="text-[11px] font-extrabold text-zinc-200 tracking-tight">
                        {bottomCaptured.slice(0, 8).map((p) => PIECE_UNICODE[p]).join('')}
                      </span>
                      {bottomMatLead > 0 && (
                        <span className="text-[10px] font-mono-tabular font-black text-white">
                          +{bottomMatLead}
                        </span>
                      )}
                    </div>
                  </div>

                  {timeControl.minutes > 0 ? (
                    <div
                      className={`px-3.5 py-1.5 rounded-xl font-mono-tabular text-sm font-black border transition-colors duration-150 ${
                        currentTurn === bottomColor && !gameResult
                          ? 'bg-white text-black border-white shadow-[0_4px_14px_rgba(255,255,255,0.22)]'
                          : 'bg-black/60 text-zinc-300 border-white/15'
                      }`}
                    >
                      {formatClock(bottomColor === 'w' ? whiteTime : blackTime)}
                    </div>
                  ) : (
                    <span className="text-xs font-mono-tabular font-extrabold text-zinc-300 px-2">∞</span>
                  )}
                </div>

                {/* Compact Match Action Dock */}
                <div className="grid grid-cols-5 gap-1.5 pt-1 pb-0.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={
                      Boolean(gameResult) || botThinking || chessRef.current.history().length === 0
                    }
                    className="h-11 rounded-xl obsidian-glass-card text-[11px] font-black text-white hover:bg-white hover:text-black disabled:opacity-35 flex items-center justify-center gap-1 transition-colors"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleHint}
                    disabled={Boolean(gameResult) || botThinking}
                    className="h-11 rounded-xl obsidian-glass-card text-[11px] font-black text-white hover:bg-white hover:text-black disabled:opacity-35 flex items-center justify-center gap-1 transition-colors"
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
                    className={`h-11 rounded-xl border text-[11px] font-black flex items-center justify-center gap-1 transition-colors ${
                      settings.xrayEnabled
                        ? 'bg-white text-black border-white shadow-md'
                        : 'obsidian-glass-card text-white hover:bg-white hover:text-black'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>X-Ray</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('ui', settings.hapticsEnabled, settings.soundEnabled);
                      updateSettings({ visualMode: settings.visualMode === '2d' ? '3d' : '2d' });
                    }}
                    className="h-11 rounded-xl obsidian-glass-card text-[11px] font-black text-white hover:bg-white hover:text-black flex items-center justify-center gap-1 transition-colors"
                  >
                    {settings.visualMode === '2d' ? (
                      <>
                        <Box className="w-3.5 h-3.5" />
                        <span>3D</span>
                      </>
                    ) : (
                      <>
                        <SquareIcon className="w-3.5 h-3.5" />
                        <span>2D</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleResign}
                    disabled={
                      Boolean(gameResult) ||
                      (chessRef.current.history().length === 0 && playerMovesRef.current === 0)
                    }
                    className="h-11 rounded-xl obsidian-glass-card text-[11px] font-black text-white hover:bg-white hover:text-black disabled:opacity-35 flex items-center justify-center gap-1 transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Resign</span>
                  </button>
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
                visualMode={settings.visualMode}
                cameraPreset={settings.cameraPreset}
                showCoordinates={settings.showCoordinates}
                hapticsEnabled={settings.hapticsEnabled}
                soundEnabled={settings.soundEnabled}
                puzzleElo={stats.puzzleElo}
                puzzlesSolved={stats.puzzlesSolved}
                puzzleStreak={stats.puzzleStreak}
                rushBestScore={stats.rushBestScore ?? 0}
                dailyHistory={stats.dailyHistory ?? []}
                completedLessons={stats.completedLessons}
                completedMasterclasses={stats.completedMasterclasses ?? []}
                completedTraps={stats.completedTraps ?? []}
                completedEndgameBosses={stats.completedEndgameBosses ?? []}
                visualizationSolved={stats.visualizationSolved ?? 0}
                weaknessReport={weaknessReport}
                initialFocus={learnFocus}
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
                pieceStyle={settings.pieceStyle}
                luxuryFinish={settings.luxuryFinish}
                onAnalyzeMatch={(match, initialPly) => setAnalyzingState({ match, initialPly })}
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
                  setStats(clean.stats);
                  setMatches(clean.matches);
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
                visualMode={settings.visualMode}
                cameraPreset={settings.cameraPreset}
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
                        className="w-full p-3.5 rounded-2xl bg-black/60 border border-white/18 hover:bg-white hover:text-black group text-left active:scale-[0.985] transition-transform transition-colors duration-150"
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
                    {gameMode === 'gauntlet' &&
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

                <div className="grid grid-cols-2 gap-2 py-3 border-y border-white/14">
                  <div>
                    <p className="text-[11px] font-extrabold text-zinc-300">Rating</p>
                    <p className="text-base font-mono-tabular font-black text-white">
                      {stats.elo}{' '}
                      {gameResult.eloDelta !== 0 && (
                        <span className="text-xs font-extrabold text-zinc-300">
                          ({gameResult.eloDelta >= 0 ? `+${gameResult.eloDelta}` : gameResult.eloDelta})
                        </span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-zinc-300">Accuracy</p>
                    <p className="text-base font-mono-tabular font-black text-white">
                      {gameResult.record.accuracy}%
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setAnalyzingState({ match: gameResult.record })}
                    className="w-full h-11 rounded-2xl platinum-cta text-xs font-black hover:brightness-95 active:scale-[0.985] transition-transform transition-all duration-150"
                  >
                    Analyze Wrong Moves & Lessons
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
                        })
                      }
                      className="h-10 rounded-xl bg-black/60 border border-white/20 text-xs font-black text-white hover:bg-white hover:text-black active:scale-[0.98] transition-transform transition-colors duration-150"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGameResult(null);
                        setView('dashboard');
                      }}
                      className="h-10 rounded-xl bg-black/60 border border-white/20 text-xs font-black text-zinc-200 hover:text-white active:scale-[0.98] transition-transform transition-colors duration-150"
                    >
                      Dashboard
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Matchmaking & Arena Mode Setup Modal */}
        <MatchmakingModal
          isOpen={matchModalOpen}
          playerElo={stats.elo}
          brainScore={brainProfile.overallScore}
          currentTimeControl={timeControl}
          matches={matches}
          botRivalries={stats.botRivalries}
          chessDNA={chessDNA}
          onClose={() => setMatchModalOpen(false)}
          onStartMatch={startNewMatch}
        />
        </div>
      </div>
    </div>
  );
}
