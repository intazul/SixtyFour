import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  Crown,
  Eye,
  HelpCircle,
  Play,
  Puzzle,
  RotateCcw,
  ShieldAlert,
  Square,
  Swords,
  Target,
  Zap,
} from 'lucide-react';
import { GRANDMASTER_STUDIES } from '../data/grandmasters';
import { PUZZLES, getDailyPuzzle, getPuzzlesForAxis } from '../data/puzzles';
import { TRAINING_MODULES } from '../data/training';
import { ENDGAME_BOSSES, TRAP_SCENARIOS, VISUALIZATION_DRILLS } from '../data/variants';
import {
  CameraPreset,
  DailyCheckupRecord,
  EndgameBossTrial,
  GrandmasterStudy,
  LuxuryFinishId,
  PieceStyleId,
  PieceType,
  PuzzleItem,
  SkillLevel,
  TrainingLesson,
  TrapScenario,
  VisualMode,
} from '../types/chess';
import { WeaknessReport, WeakPositionDrill } from '../utils/weaknessAnalysis';
import { Board2D } from './Board2D';
import { Board3D } from './Board3D';
import { ChessPiece2D } from './ChessPieces2D';
import { triggerHaptic } from '../utils/haptics';
import { getLocalDateKey } from '../utils/storage';

export type LearnSubTab = 'modules' | 'weakness' | 'masters' | 'puzzles' | 'rush' | 'daily';

export interface LearnInitialFocus {
  tab: LearnSubTab;
  axisKey?: string;
  axisLabel?: string;
  lessonId?: string;
  nonce?: number;
}

interface LearnViewProps {
  pieceStyle: PieceStyleId;
  luxuryFinish?: LuxuryFinishId;
  visualMode: VisualMode;
  cameraPreset: CameraPreset;
  showCoordinates: boolean;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  puzzleElo: number;
  puzzlesSolved: number;
  puzzleStreak: number;
  rushBestScore: number;
  dailyHistory: DailyCheckupRecord[];
  completedLessons: string[];
  completedMasterclasses: string[];
  completedTraps?: string[];
  completedEndgameBosses?: string[];
  visualizationSolved?: number;
  weaknessReport: WeaknessReport;
  initialFocus?: LearnInitialFocus | null;
  onPuzzleResult: (solved: boolean, puzzleRating: number) => void;
  onRushFinished: (score: number) => void;
  onDailyCompleted: (record: DailyCheckupRecord) => void;
  onLessonCompleted: (lessonId: string) => void;
  onMasterclassCompleted: (studyId: string) => void;
  onTrapCompleted?: (trapId: string) => void;
  onVisualizationSolved?: () => void;
  onStartEndgameBoss?: (boss: EndgameBossTrial) => void;
  onBack: () => void;
}

const PIECE_CURATED_LESSONS: { piece: PieceType; title: string; focus: string; lessonId: string }[] = [
  { piece: 'n', title: 'Knight Outposts & Forks', focus: 'Double attacks & central squares', lessonId: 'les-fork-pattern' },
  { piece: 'b', title: 'Bishop Pair & Pins', focus: 'Long diagonals & open batteries', lessonId: 'les-bishop-pair' },
  { piece: 'r', title: 'Rook Files & 7th Rank', focus: 'Open-file invasion & endgame shields', lessonId: 'les-rook-7th' },
  { piece: 'q', title: 'Queen Safety & Double Threats', focus: 'Centralizing without blundering', lessonId: 'les-queen-centralize' },
  { piece: 'p', title: 'Pawn Structure & Gambits', focus: 'Central breaks & pawn chains', lessonId: 'les-queens-gambit' },
  { piece: 'k', title: 'King Safety & Opposition', focus: 'Early castling & endgame king activity', lessonId: 'les-opposition' },
];

export const LearnView: React.FC<LearnViewProps> = ({
  pieceStyle,
  luxuryFinish = 'obsidian',
  visualMode,
  cameraPreset,
  showCoordinates,
  hapticsEnabled,
  soundEnabled,
  puzzleElo,
  puzzlesSolved,
  puzzleStreak,
  rushBestScore,
  dailyHistory,
  completedLessons,
  completedMasterclasses,
  completedTraps = [],
  completedEndgameBosses = [],
  visualizationSolved = 0,
  weaknessReport,
  initialFocus,
  onPuzzleResult,
  onRushFinished,
  onDailyCompleted,
  onLessonCompleted,
  onMasterclassCompleted,
  onTrapCompleted,
  onVisualizationSolved,
  onStartEndgameBoss,
  onBack,
}) => {
  const [subTab, setSubTab] = useState<LearnSubTab>(initialFocus?.tab ?? 'modules');
  const [levelFilter, setLevelFilter] = useState<'All' | SkillLevel>('All');

  // Grandmaster study state
  const [activeStudy, setActiveStudy] = useState<GrandmasterStudy | null>(null);
  const [studyPly, setStudyPly] = useState<number>(0);

  // Standard Puzzle state
  const filteredPuzzles = PUZZLES.filter((p) =>
    levelFilter === 'All' ? true : p.level === levelFilter
  );
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const activePuzzle: PuzzleItem = filteredPuzzles[puzzleIdx % filteredPuzzles.length] ?? PUZZLES[0];
  const [puzzleFen, setPuzzleFen] = useState(activePuzzle.fen);
  const [puzzleStep, setPuzzleStep] = useState(0);
  const [puzzleStatus, setPuzzleStatus] = useState<'solving' | 'wrong' | 'solved'>('solving');
  const [showPuzzleHint, setShowPuzzleHint] = useState(false);
  const [puzzleLastMove, setPuzzleLastMove] = useState<{ from: string; to: string } | null>(null);

  // Rush / Axis Fix Sprint state
  const [rushAxis, setRushAxis] = useState<{ key: string; label: string } | null>(null);
  const [rushPhase, setRushPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [rushTimeLeft, setRushTimeLeft] = useState<number>(90);
  const [rushScore, setRushScore] = useState<number>(0);
  const [rushSolvedCount, setRushSolvedCount] = useState<number>(0);
  const [rushCombo, setRushCombo] = useState<number>(1);
  const [rushBestCombo, setRushBestCombo] = useState<number>(1);
  const [rushPoolIdx, setRushPoolIdx] = useState<number>(0);
  const [rushStep, setRushStep] = useState<number>(0);
  const [rushFen, setRushFen] = useState<string>(PUZZLES[0].fen);
  const [rushLastMove, setRushLastMove] = useState<{ from: string; to: string } | null>(null);
  const [rushFlash, setRushFlash] = useState<'correct' | 'wrong' | null>(null);
  const rushScoreRef = useRef(0);

  // Daily Checkup state
  const todayKey = getLocalDateKey();
  const dailyPuzzle = useMemo(() => getDailyPuzzle(todayKey), [todayKey]);
  const todayRecord = useMemo(
    () => dailyHistory.find((d) => d.dateKey === todayKey) ?? null,
    [dailyHistory, todayKey]
  );
  const [dailyFen, setDailyFen] = useState<string>(dailyPuzzle.fen);
  const [dailyStep, setDailyStep] = useState<number>(0);
  const [dailyStatus, setDailyStatus] = useState<'solving' | 'wrong' | 'solved'>(
    todayRecord?.solved ? 'solved' : 'solving'
  );
  const [dailyWrongCount, setDailyWrongCount] = useState<number>(0);
  const [dailyLastMove, setDailyLastMove] = useState<{ from: string; to: string } | null>(null);
  const dailyStartRef = useRef<number>(Date.now());

  // Training Module state
  const [activeLesson, setActiveLesson] = useState<TrainingLesson | null>(null);
  const [lessonFen, setLessonFen] = useState<string>('');
  const [lessonStepIdx, setLessonStepIdx] = useState(0);
  const [lessonFeedback, setLessonFeedback] = useState<string | null>(null);
  const [lessonLastMove, setLessonLastMove] = useState<{ from: string; to: string } | null>(null);

  // Version 2.0 Labs state (Traps Lab, Pure Visualization, Endgame Bosses)
  const [activeLab, setActiveLab] = useState<'none' | 'traps' | 'visualization' | 'bosses'>('none');
  const [activeTrap, setActiveTrap] = useState<TrapScenario | null>(null);
  const [trapFen, setTrapFen] = useState('');
  const [trapStepIdx, setTrapStepIdx] = useState(0);
  const [trapFeedback, setTrapFeedback] = useState<string | null>(null);
  const [trapLastMove, setTrapLastMove] = useState<{ from: string; to: string } | null>(null);

  const [visIdx, setVisIdx] = useState(0);
  const [visStatus, setVisStatus] = useState<'calculating' | 'wrong' | 'solved'>('calculating');
  const [visTappedSquare, setVisTappedSquare] = useState<string | null>(null);

  // Interactive Weakness Fix Drill (Player's own past mistakes)
  const [weakDrillIdx, setWeakDrillIdx] = useState(0);
  const activeWeakDrill: WeakPositionDrill | null =
    weaknessReport.weakPositions[weakDrillIdx % Math.max(1, weaknessReport.weakPositions.length)] ??
    null;
  const [weakDrillFen, setWeakDrillFen] = useState<string>(activeWeakDrill?.fenBefore ?? '');
  const [weakDrillStatus, setWeakDrillStatus] = useState<'solving' | 'wrong' | 'solved'>('solving');
  const [weakDrillShowHint, setWeakDrillShowHint] = useState(false);

  useEffect(() => {
    if (activeWeakDrill) {
      setWeakDrillFen(activeWeakDrill.fenBefore);
      setWeakDrillStatus('solving');
      setWeakDrillShowHint(false);
    }
  }, [activeWeakDrill]);

  const rushPool = useMemo(() => {
    return rushAxis ? getPuzzlesForAxis(rushAxis.key) : PUZZLES;
  }, [rushAxis]);

  const activeRushPuzzle = rushPool[rushPoolIdx % rushPool.length] ?? PUZZLES[0];

  const allLessons = useMemo(() => TRAINING_MODULES.flatMap((m) => m.lessons), []);
  const nextCurriculumLesson = useMemo(
    () => allLessons.find((l) => !completedLessons.includes(l.id)) ?? allLessons[0],
    [allLessons, completedLessons]
  );

  const curriculumProgress = useMemo(() => {
    const totalItems = allLessons.length + GRANDMASTER_STUDIES.length;
    const doneItems = completedLessons.length + completedMasterclasses.length;
    const pct = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0;
    return { doneItems, totalItems, pct };
  }, [allLessons.length, completedLessons.length, completedMasterclasses.length]);

  const openLessonById = useCallback(
    (lessonId: string) => {
      const found = allLessons.find((l) => l.id === lessonId);
      if (found) {
        setActiveLesson(found);
        setLessonFen(found.initialFen);
        setLessonStepIdx(0);
        setLessonFeedback(null);
        setLessonLastMove(null);
        triggerHaptic('ui', hapticsEnabled, soundEnabled);
      }
    },
    [allLessons, hapticsEnabled, soundEnabled]
  );

  const startRushSession = useCallback(
    (axisInfo: { key: string; label: string } | null) => {
      const pool = axisInfo ? getPuzzlesForAxis(axisInfo.key) : PUZZLES;
      const duration = axisInfo ? 60 : 90;
      setRushAxis(axisInfo);
      setRushPhase('running');
      setRushTimeLeft(duration);
      setRushScore(0);
      rushScoreRef.current = 0;
      setRushSolvedCount(0);
      setRushCombo(1);
      setRushBestCombo(1);
      setRushPoolIdx(0);
      setRushStep(0);
      setRushFen(pool[0].fen);
      setRushLastMove(null);
      setRushFlash(null);
      triggerHaptic('ui', hapticsEnabled, soundEnabled);
    },
    [hapticsEnabled, soundEnabled]
  );

  // Sync deep-linked tab or Axis Fix / Weakness Coach trigger
  useEffect(() => {
    if (!initialFocus) return;
    setActiveStudy(null);
    setActiveLesson(null);
    setActiveLab('none');
    setActiveTrap(null);
    setSubTab(initialFocus.tab);
    if (initialFocus.lessonId) {
      openLessonById(initialFocus.lessonId);
    } else if (initialFocus.tab === 'rush' && initialFocus.axisKey && initialFocus.axisLabel) {
      startRushSession({ key: initialFocus.axisKey, label: initialFocus.axisLabel });
    } else if (initialFocus.tab === 'rush') {
      setRushAxis(null);
      setRushPhase('ready');
    } else if (initialFocus.tab === 'daily') {
      dailyStartRef.current = Date.now();
      setDailyFen(dailyPuzzle.fen);
      setDailyStep(0);
      setDailyWrongCount(0);
      setDailyLastMove(null);
      setDailyStatus(todayRecord?.solved ? 'solved' : 'solving');
    }
  }, [initialFocus?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rush countdown interval
  useEffect(() => {
    if (subTab !== 'rush' || rushPhase !== 'running') return;
    const id = window.setInterval(() => {
      setRushTimeLeft((prev) => {
        if (prev <= 1) {
          setRushPhase('done');
          triggerHaptic('win', hapticsEnabled, soundEnabled);
          onRushFinished(rushScoreRef.current);
          return 0;
        }
        if (prev <= 10) {
          triggerHaptic('tick', hapticsEnabled, soundEnabled);
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [subTab, rushPhase, hapticsEnabled, soundEnabled, onRushFinished]);

  // Precompute all boards for active Grandmaster study
  const studyTimeline = useMemo(() => {
    if (!activeStudy) return [];
    const c = new Chess();
    const list: {
      ply: number;
      moveNumber: number;
      color: 'w' | 'b';
      san: string;
      from: string;
      to: string;
      fen: string;
      tag?: string;
      comment: string;
    }[] = [];

    activeStudy.moves.forEach((entry, idx) => {
      const m = c.move(entry.san);
      if (m) {
        list.push({
          ply: idx + 1,
          moveNumber: Math.floor(idx / 2) + 1,
          color: m.color,
          san: m.san,
          from: m.from,
          to: m.to,
          fen: c.fen(),
          tag: entry.tag,
          comment: entry.comment,
        });
      }
    });
    return list;
  }, [activeStudy]);

  const loadPuzzle = (p: PuzzleItem) => {
    setPuzzleFen(p.fen);
    setPuzzleStep(0);
    setPuzzleStatus('solving');
    setShowPuzzleHint(false);
    setPuzzleLastMove(null);
  };

  const handleSelectFilter = (lvl: 'All' | SkillLevel) => {
    setLevelFilter(lvl);
    const list = PUZZLES.filter((p) => (lvl === 'All' ? true : p.level === lvl));
    setPuzzleIdx(0);
    if (list[0]) loadPuzzle(list[0]);
  };

  const handlePuzzleMove = (from: string, to: string, promotion?: PieceType): boolean => {
    if (puzzleStatus === 'solved') return false;
    const chess = new Chess(puzzleFen);
    let played = null;
    try {
      played = chess.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      played = null;
    }
    if (!played) return false;

    const expectedSan = activePuzzle.solutionSan[puzzleStep];
    if (played.san !== expectedSan) {
      triggerHaptic('error', hapticsEnabled, soundEnabled);
      setPuzzleStatus('wrong');
      if (puzzleStep === 0) onPuzzleResult(false, activePuzzle.rating);
      return false;
    }

    triggerHaptic(played.captured ? 'capture' : 'move', hapticsEnabled, soundEnabled);
    setPuzzleFen(chess.fen());
    setPuzzleLastMove({ from: played.from, to: played.to });

    const nextStep = puzzleStep + 1;
    if (nextStep >= activePuzzle.solutionSan.length) {
      setPuzzleStatus('solved');
      triggerHaptic('win', hapticsEnabled, soundEnabled);
      onPuzzleResult(true, activePuzzle.rating);
      return true;
    }

    setPuzzleStep(nextStep);
    window.setTimeout(() => {
      const replySan = activePuzzle.solutionSan[nextStep];
      const replyChess = new Chess(chess.fen());
      const replyMove = replyChess.move(replySan);
      if (replyMove) {
        triggerHaptic('move', hapticsEnabled, soundEnabled);
        setPuzzleFen(replyChess.fen());
        setPuzzleLastMove({ from: replyMove.from, to: replyMove.to });
        setPuzzleStep(nextStep + 1);
      }
    }, 320);

    return true;
  };

  const handleRushMove = (from: string, to: string, promotion?: PieceType): boolean => {
    if (rushPhase !== 'running') return false;
    const chess = new Chess(rushFen);
    let played = null;
    try {
      played = chess.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      played = null;
    }
    if (!played) return false;

    const expectedSan = activeRushPuzzle.solutionSan[rushStep];
    if (played.san !== expectedSan) {
      triggerHaptic('error', hapticsEnabled, soundEnabled);
      setRushCombo(1);
      setRushFlash('wrong');
      window.setTimeout(() => setRushFlash(null), 350);
      return false;
    }

    triggerHaptic('tick', hapticsEnabled, soundEnabled);
    setRushFen(chess.fen());
    setRushLastMove({ from: played.from, to: played.to });

    const nextStep = rushStep + 1;
    if (nextStep >= activeRushPuzzle.solutionSan.length) {
      const gained = rushCombo;
      const nextScore = rushScoreRef.current + gained;
      rushScoreRef.current = nextScore;
      setRushScore(nextScore);
      setRushSolvedCount((c) => c + 1);
      const nextCombo = Math.min(8, rushCombo * 2);
      setRushCombo(nextCombo);
      setRushBestCombo((b) => Math.max(b, nextCombo));
      setRushFlash('correct');
      onPuzzleResult(true, activeRushPuzzle.rating);

      window.setTimeout(() => {
        setRushFlash(null);
        const nextIdx = (rushPoolIdx + 1) % rushPool.length;
        setRushPoolIdx(nextIdx);
        setRushStep(0);
        setRushFen(rushPool[nextIdx].fen);
        setRushLastMove(null);
      }, 240);
      return true;
    }

    setRushStep(nextStep);
    window.setTimeout(() => {
      const replySan = activeRushPuzzle.solutionSan[nextStep];
      const replyChess = new Chess(chess.fen());
      const rep = replyChess.move(replySan);
      if (rep) {
        setRushFen(replyChess.fen());
        setRushLastMove({ from: rep.from, to: rep.to });
        setRushStep(nextStep + 1);
      }
    }, 220);

    return true;
  };

  const handleDailyMove = (from: string, to: string, promotion?: PieceType): boolean => {
    if (dailyStatus === 'solved') return false;
    const chess = new Chess(dailyFen);
    let played = null;
    try {
      played = chess.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      played = null;
    }
    if (!played) return false;

    const expectedSan = dailyPuzzle.solutionSan[dailyStep];
    if (played.san !== expectedSan) {
      triggerHaptic('error', hapticsEnabled, soundEnabled);
      setDailyStatus('wrong');
      setDailyWrongCount((w) => w + 1);
      return false;
    }

    triggerHaptic(played.captured ? 'capture' : 'move', hapticsEnabled, soundEnabled);
    setDailyFen(chess.fen());
    setDailyLastMove({ from: played.from, to: played.to });

    const nextStep = dailyStep + 1;
    if (nextStep >= dailyPuzzle.solutionSan.length) {
      setDailyStatus('solved');
      triggerHaptic('win', hapticsEnabled, soundEnabled);
      const elapsedSec = Math.max(1, Math.round((Date.now() - dailyStartRef.current) / 1000));
      const rawScore = 10.0 - dailyWrongCount * 1.5 - Math.max(0, (elapsedSec - 10) * 0.06);
      const finalScore = Math.round(Math.max(1.0, Math.min(10.0, rawScore)) * 100) / 100;
      onPuzzleResult(true, dailyPuzzle.rating);
      onDailyCompleted({
        dateKey: todayKey,
        puzzleId: dailyPuzzle.id,
        score: finalScore,
        solved: true,
        elapsedSec,
      });
      return true;
    }

    setDailyStep(nextStep);
    window.setTimeout(() => {
      const replySan = dailyPuzzle.solutionSan[nextStep];
      const replyChess = new Chess(chess.fen());
      const rep = replyChess.move(replySan);
      if (rep) {
        triggerHaptic('move', hapticsEnabled, soundEnabled);
        setDailyFen(replyChess.fen());
        setDailyLastMove({ from: rep.from, to: rep.to });
        setDailyStep(nextStep + 1);
      }
    }, 320);

    return true;
  };

  const handleWeakDrillMove = (from: string, to: string, promotion?: PieceType): boolean => {
    if (!activeWeakDrill || weakDrillStatus === 'solved') return false;
    const chess = new Chess(weakDrillFen);
    let played = null;
    try {
      played = chess.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      played = null;
    }
    if (!played) return false;

    if (played.san !== activeWeakDrill.betterSan) {
      triggerHaptic('error', hapticsEnabled, soundEnabled);
      setWeakDrillStatus('wrong');
      return false;
    }

    triggerHaptic('win', hapticsEnabled, soundEnabled);
    setWeakDrillFen(chess.fen());
    setWeakDrillStatus('solved');
    return true;
  };

  const openLesson = (lesson: TrainingLesson) => {
    setActiveLesson(lesson);
    setLessonFen(lesson.initialFen);
    setLessonStepIdx(0);
    setLessonFeedback(null);
    setLessonLastMove(null);
  };

  const handleLessonMove = (from: string, to: string, promotion?: PieceType): boolean => {
    if (!activeLesson) return false;
    const step = activeLesson.steps[lessonStepIdx];
    if (!step || !step.expectedMoveSan) return false;

    const chess = new Chess(lessonFen);
    let played = null;
    try {
      played = chess.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      played = null;
    }
    if (!played) return false;

    if (played.san !== step.expectedMoveSan) {
      triggerHaptic('error', hapticsEnabled, soundEnabled);
      setLessonFeedback(`Try ${step.expectedMoveSan} — ${step.instruction}`);
      return false;
    }

    triggerHaptic(played.captured ? 'capture' : 'move', hapticsEnabled, soundEnabled);
    setLessonFeedback(null);
    setLessonFen(chess.fen());
    setLessonLastMove({ from: played.from, to: played.to });

    const advance = () => {
      if (lessonStepIdx + 1 >= activeLesson.steps.length) {
        triggerHaptic('win', hapticsEnabled, soundEnabled);
        onLessonCompleted(activeLesson.id);
        setLessonStepIdx(activeLesson.steps.length);
      } else {
        setLessonStepIdx((i) => i + 1);
      }
    };

    if (step.autoReplySan) {
      window.setTimeout(() => {
        const replyChess = new Chess(chess.fen());
        const rep = replyChess.move(step.autoReplySan!);
        if (rep) {
          triggerHaptic('move', hapticsEnabled, soundEnabled);
          setLessonFen(replyChess.fen());
          setLessonLastMove({ from: rep.from, to: rep.to });
        }
        advance();
      }, 340);
    } else {
      advance();
    }

    return true;
  };

  const openTrapScenario = (trap: TrapScenario) => {
    setActiveTrap(trap);
    setTrapFen(trap.initialFen);
    setTrapStepIdx(0);
    setTrapFeedback(null);
    setTrapLastMove(null);
    triggerHaptic('ui', hapticsEnabled, soundEnabled);
  };

  const handleTrapMove = (from: string, to: string, promotion?: PieceType): boolean => {
    if (!activeTrap) return false;
    const step = activeTrap.steps[trapStepIdx];
    if (!step) return false;

    const chess = new Chess(trapFen);
    let played = null;
    try {
      played = chess.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      played = null;
    }
    if (!played) return false;

    if (played.san !== step.expectedMoveSan) {
      triggerHaptic('error', hapticsEnabled, soundEnabled);
      setTrapFeedback(`Watch out — ${played.san} misses the refutation. Try ${step.expectedMoveSan}.`);
      return false;
    }

    triggerHaptic(played.captured ? 'capture' : 'move', hapticsEnabled, soundEnabled);
    setTrapFeedback(null);
    setTrapFen(chess.fen());
    setTrapLastMove({ from: played.from, to: played.to });

    const advance = () => {
      if (trapStepIdx + 1 >= activeTrap.steps.length) {
        triggerHaptic('win', hapticsEnabled, soundEnabled);
        onTrapCompleted?.(activeTrap.id);
        setTrapStepIdx(activeTrap.steps.length);
      } else {
        setTrapStepIdx((i) => i + 1);
      }
    };

    if (step.autoReplySan) {
      window.setTimeout(() => {
        const replyChess = new Chess(chess.fen());
        const rep = replyChess.move(step.autoReplySan!);
        if (rep) {
          triggerHaptic('move', hapticsEnabled, soundEnabled);
          setTrapFen(replyChess.fen());
          setTrapLastMove({ from: rep.from, to: rep.to });
        }
        advance();
      }, 340);
    } else {
      advance();
    }
    return true;
  };

  // Active Grandmaster Study Interactive Viewer
  if (activeStudy) {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const currentNode = studyPly > 0 ? studyTimeline[studyPly - 1] : null;
    const currentFen = currentNode ? currentNode.fen : startFen;

    const stepTo = (nextPly: number) => {
      const clamped = Math.max(0, Math.min(studyTimeline.length, nextPly));
      setStudyPly(clamped);
      triggerHaptic('select', hapticsEnabled, soundEnabled);
      if (clamped === studyTimeline.length) {
        onMasterclassCompleted(activeStudy.id);
      }
    };

    return (
      <div className="flex flex-col h-full overflow-hidden bg-white/70">
        <div className="flex items-center justify-between px-4 py-3 bg-white/95 border-b border-black/15 shrink-0">
          <button
            type="button"
            onClick={() => setActiveStudy(null)}
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-black min-h-[36px] px-2 -ml-2 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Learning</span>
          </button>
          <div className="text-center min-w-0 px-2">
            <h2 className="text-xs font-extrabold text-black truncate">{activeStudy.title}</h2>
            <p className="text-[10px] font-semibold text-zinc-500 truncate">{activeStudy.opening}</p>
          </div>
          <span className="text-[11px] font-mono-tabular font-bold text-black shrink-0">
            {studyPly}/{studyTimeline.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3 space-y-3">
          <div className="w-full max-w-[380px] mx-auto">
            {visualMode === '3d' ? (
              <Board3D
                fen={currentFen}
                orientation={activeStudy.perspective}
                pieceStyle={pieceStyle}
                luxuryFinish={luxuryFinish}
                cameraPreset={cameraPreset}
                interactive={false}
                lastMove={currentNode ? { from: currentNode.from, to: currentNode.to } : null}
                onMove={() => false}
              />
            ) : (
              <Board2D
                fen={currentFen}
                orientation={activeStudy.perspective}
                pieceStyle={pieceStyle}
                luxuryFinish={luxuryFinish}
                showCoordinates={showCoordinates}
                interactive={false}
                lastMove={currentNode ? { from: currentNode.from, to: currentNode.to } : null}
                onMove={() => false}
              />
            )}
          </div>

          <div className="grid grid-cols-4 gap-2 max-w-[380px] mx-auto">
            <button
              type="button"
              onClick={() => stepTo(0)}
              disabled={studyPly === 0}
              aria-label="Start of game"
              className="h-10 rounded-xl bg-white border border-black/12 flex items-center justify-center text-black disabled:opacity-30 hover:bg-zinc-100"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepTo(studyPly - 1)}
              disabled={studyPly === 0}
              aria-label="Previous move"
              className="h-10 rounded-xl bg-white border border-black/12 flex items-center justify-center text-black disabled:opacity-30 hover:bg-zinc-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepTo(studyPly + 1)}
              disabled={studyPly === studyTimeline.length}
              aria-label="Next move"
              className="h-10 rounded-xl bg-black text-white flex items-center justify-center disabled:opacity-30 hover:bg-zinc-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepTo(studyTimeline.length)}
              disabled={studyPly === studyTimeline.length}
              aria-label="Final move"
              className="h-10 rounded-xl bg-white border border-black/12 flex items-center justify-center text-black disabled:opacity-30 hover:bg-zinc-100"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>

          <div className="luxury-card rounded-2xl p-4 space-y-1.5">
            {currentNode ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-black">
                    {currentNode.moveNumber}
                    {currentNode.color === 'w' ? '. ' : '... '}
                    {currentNode.san}
                  </span>
                  {currentNode.tag && (
                    <span className="text-[11px] font-bold text-zinc-700">{currentNode.tag}</span>
                  )}
                </div>
                <p className="text-xs font-medium text-zinc-700 leading-relaxed">{currentNode.comment}</p>
              </>
            ) : (
              <>
                <p className="text-xs font-extrabold text-black">{activeStudy.players}</p>
                <p className="text-xs font-medium text-zinc-700 leading-relaxed">{activeStudy.summary}</p>
              </>
            )}
          </div>

          <div className="luxury-card rounded-2xl p-3.5">
            <p className="text-xs font-bold text-zinc-700 mb-2">
              Complete Moves & Critical Turning Points
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {studyTimeline.map((node) => {
                const active = studyPly === node.ply;
                return (
                  <button
                    key={node.ply}
                    type="button"
                    onClick={() => stepTo(node.ply)}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-xs border transition-all ${
                      active
                        ? 'bg-black text-white border-black font-bold'
                        : 'bg-[#F8F8FA] text-black border-black/10 hover:border-black/30 font-semibold'
                    }`}
                  >
                    <span className="font-mono-tabular">
                      {node.moveNumber}
                      {node.color === 'w' ? '.' : '...'} {node.san}
                    </span>
                    {node.tag && (
                      <span className={`text-[10px] truncate ml-1 font-bold ${active ? 'text-zinc-300' : 'text-zinc-500'}`}>
                        {node.tag}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active Training Lesson Interactive View
  if (activeLesson) {
    const isFinished = lessonStepIdx >= activeLesson.steps.length;
    const currentStep = activeLesson.steps[Math.min(lessonStepIdx, activeLesson.steps.length - 1)];

    return (
      <div className="flex flex-col h-full overflow-hidden bg-white/70">
        <div className="flex items-center justify-between px-4 py-3 bg-white/95 border-b border-black/15 shrink-0">
          <button
            type="button"
            onClick={() => setActiveLesson(null)}
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-black min-h-[36px] px-2 -ml-2 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Learning</span>
          </button>
          <span className="text-xs font-extrabold text-black truncate max-w-[200px]">
            {activeLesson.title}
          </span>
          <button
            type="button"
            onClick={() => openLesson(activeLesson)}
            aria-label="Restart lesson"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 hover:text-black hover:bg-black/5"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3 space-y-3">
          <div className="w-full max-w-[380px] mx-auto">
            {visualMode === '3d' ? (
              <Board3D
                fen={lessonFen}
                orientation={activeLesson.playerColor}
                pieceStyle={pieceStyle}
                luxuryFinish={luxuryFinish}
                cameraPreset={cameraPreset}
                interactive={!isFinished}
                lastMove={lessonLastMove}
                highlightSquares={!isFinished ? currentStep.highlightSquares : []}
                onMove={handleLessonMove}
              />
            ) : (
              <Board2D
                fen={lessonFen}
                orientation={activeLesson.playerColor}
                pieceStyle={pieceStyle}
                luxuryFinish={luxuryFinish}
                showCoordinates={showCoordinates}
                interactive={!isFinished}
                lastMove={lessonLastMove}
                highlightSquares={!isFinished ? currentStep.highlightSquares : []}
                onMove={handleLessonMove}
              />
            )}
          </div>

          <div className="luxury-card rounded-2xl p-4 space-y-2.5">
            {isFinished ? (
              <>
                <div className="flex items-center gap-2 text-black">
                  <Check className="w-4 h-4" />
                  <span className="text-sm font-extrabold">Lesson Complete</span>
                </div>
                <p className="text-xs font-medium text-zinc-700 leading-relaxed">{currentStep.conceptNote}</p>
                <button
                  type="button"
                  onClick={() => setActiveLesson(null)}
                  className="w-full h-11 rounded-xl obsidian-cta text-white text-xs font-bold hover:opacity-95 transition-opacity"
                >
                  Return to Academy
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
                  <span>{activeLesson.level} Drill</span>
                  <span className="font-mono-tabular text-black">
                    Step {lessonStepIdx + 1} / {activeLesson.steps.length}
                  </span>
                </div>
                <p className="text-sm font-extrabold text-black leading-snug">{currentStep.instruction}</p>
                <p className="text-xs font-medium text-zinc-700 leading-relaxed">{currentStep.conceptNote}</p>
                {lessonFeedback && (
                  <p className="text-xs font-bold text-black pt-2 border-t border-black/10">
                    {lessonFeedback}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Active Version 2.0 Labs Views (Trap Lab / Pure Visualization / Endgame Bosses)
  if (activeLab === 'traps') {
    if (activeTrap) {
      const finished = trapStepIdx >= activeTrap.steps.length;
      const step = activeTrap.steps[Math.min(trapStepIdx, activeTrap.steps.length - 1)];
      return (
        <div className="flex flex-col h-full overflow-hidden bg-white/70">
          <div className="flex items-center justify-between px-4 py-3 bg-white/95 border-b border-black/15 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTrap(null)}
              className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-black min-h-[36px] px-2 -ml-2 rounded-lg"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Traps Lab</span>
            </button>
            <span className="text-xs font-extrabold text-black truncate max-w-[200px]">
              {activeTrap.title}
            </span>
            <button
              type="button"
              onClick={() => openTrapScenario(activeTrap)}
              aria-label="Restart trap drill"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 hover:text-black hover:bg-black/5"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3 space-y-3">
            <div className="w-full max-w-[380px] mx-auto">
              {visualMode === '3d' ? (
                <Board3D
                  fen={trapFen}
                  orientation={activeTrap.side}
                  pieceStyle={pieceStyle}
                  luxuryFinish={luxuryFinish}
                  cameraPreset={cameraPreset}
                  interactive={!finished}
                  lastMove={trapLastMove}
                  highlightSquares={!finished ? step.highlightSquares : []}
                  onMove={handleTrapMove}
                />
              ) : (
                <Board2D
                  fen={trapFen}
                  orientation={activeTrap.side}
                  pieceStyle={pieceStyle}
                  luxuryFinish={luxuryFinish}
                  showCoordinates={showCoordinates}
                  interactive={!finished}
                  lastMove={trapLastMove}
                  highlightSquares={!finished ? step.highlightSquares : []}
                  onMove={handleTrapMove}
                />
              )}
            </div>

            <div className="luxury-card rounded-2xl p-4 space-y-2.5">
              {finished ? (
                <>
                  <div className="flex items-center gap-2 text-black">
                    <Check className="w-4 h-4" />
                    <span className="text-sm font-extrabold">Trap Mastered</span>
                  </div>
                  <p className="text-xs font-medium text-zinc-700 leading-relaxed">{step.note}</p>
                  <button
                    type="button"
                    onClick={() => setActiveTrap(null)}
                    className="w-full h-11 rounded-xl obsidian-cta text-white text-xs font-bold"
                  >
                    Back to Traps Lab
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
                    <span>{activeTrap.opening}</span>
                    <span className="font-mono-tabular text-black">
                      Move {trapStepIdx + 1} / {activeTrap.steps.length}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-black leading-snug">{step.instruction}</p>
                  <p className="text-xs font-medium text-zinc-700 leading-relaxed">{step.note}</p>
                  {trapFeedback && (
                    <p className="text-xs font-bold text-black pt-2 border-t border-black/10">
                      {trapFeedback}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full overflow-hidden bg-white/70">
        <div className="flex items-center justify-between px-4 py-3 bg-white/95 border-b border-black/15 shrink-0">
          <button
            type="button"
            onClick={() => setActiveLab('none')}
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-black min-h-[36px] px-2 -ml-2 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Academy</span>
          </button>
          <h2 className="font-display text-base font-extrabold text-black">Opening & Trap Lab</h2>
          <span className="text-xs font-mono-tabular font-bold text-zinc-600">
            {completedTraps.length}/{TRAP_SCENARIOS.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-3">
          <div className="rounded-2xl bg-black text-white p-4 space-y-1.5">
            <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-400 font-bold">
              Survival & Counter-Gambits
            </span>
            <h3 className="font-display text-lg font-extrabold text-white">
              Defuse Famous Opening Traps
            </h3>
            <p className="text-xs font-medium text-zinc-300 leading-relaxed">
              Drill exact move-by-move refutations against aggressive gambits and early queen raids.
            </p>
          </div>

          {TRAP_SCENARIOS.map((trap) => {
            const done = completedTraps.includes(trap.id);
            return (
              <button
                key={trap.id}
                type="button"
                onClick={() => openTrapScenario(trap)}
                className="w-full luxury-card rounded-2xl p-4 text-left hover:border-black/40 transition-all space-y-2"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
                  <span>
                    {trap.opening} · {trap.side === 'w' ? 'White' : 'Black'}
                  </span>
                  <span className="font-mono-tabular text-black font-extrabold">
                    {done ? 'Cleared ✓' : `${trap.difficulty} →`}
                  </span>
                </div>
                <h4 className="text-sm font-extrabold text-black">{trap.title}</h4>
                <p className="text-xs font-medium text-zinc-700 leading-relaxed">{trap.summary}</p>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeLab === 'visualization') {
    const drill = VISUALIZATION_DRILLS[visIdx % VISUALIZATION_DRILLS.length];
    return (
      <div className="flex flex-col h-full overflow-hidden bg-white/70">
        <div className="flex items-center justify-between px-4 py-3 bg-white/95 border-b border-black/15 shrink-0">
          <button
            type="button"
            onClick={() => setActiveLab('none')}
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-black min-h-[36px] px-2 -ml-2 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Academy</span>
          </button>
          <h2 className="font-display text-base font-extrabold text-black">Pure Visualization</h2>
          <span className="text-xs font-mono-tabular font-bold text-zinc-600">
            {visIdx + 1}/{VISUALIZATION_DRILLS.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3 space-y-3">
          <div className="flex items-center justify-between text-xs px-1">
            <span className="font-extrabold text-black">{drill.title}</span>
            <span className="font-mono-tabular font-bold text-zinc-600">
              {drill.level} · {visualizationSolved} solved
            </span>
          </div>

          <div className="w-full max-w-[380px] mx-auto">
            {visualMode === '3d' ? (
              <Board3D
                fen={drill.fen}
                orientation="w"
                pieceStyle={pieceStyle}
                luxuryFinish={luxuryFinish}
                cameraPreset={cameraPreset}
                interactive={false}
                allowEmptySquareTap={visStatus !== 'solved'}
                highlightSquares={
                  visStatus === 'solved'
                    ? [drill.targetSquare]
                    : visTappedSquare
                      ? [visTappedSquare]
                      : []
                }
                onMove={() => false}
                onSelectSquare={(sq) => {
                  if (!sq || visStatus === 'solved') return;
                  setVisTappedSquare(sq);
                  if (sq === drill.targetSquare) {
                    setVisStatus('solved');
                    triggerHaptic('win', hapticsEnabled, soundEnabled);
                    onVisualizationSolved?.();
                  } else {
                    setVisStatus('wrong');
                    triggerHaptic('error', hapticsEnabled, soundEnabled);
                  }
                }}
              />
            ) : (
              <Board2D
                fen={drill.fen}
                orientation="w"
                pieceStyle={pieceStyle}
                luxuryFinish={luxuryFinish}
                showCoordinates={showCoordinates}
                interactive={false}
                allowEmptySquareTap={visStatus !== 'solved'}
                highlightSquares={
                  visStatus === 'solved'
                    ? [drill.targetSquare]
                    : visTappedSquare
                      ? [visTappedSquare]
                      : []
                }
                onMove={() => false}
                onSelectSquare={(sq) => {
                  if (!sq || visStatus === 'solved') return;
                  setVisTappedSquare(sq);
                  if (sq === drill.targetSquare) {
                    setVisStatus('solved');
                    triggerHaptic('win', hapticsEnabled, soundEnabled);
                    onVisualizationSolved?.();
                  } else {
                    setVisStatus('wrong');
                    triggerHaptic('error', hapticsEnabled, soundEnabled);
                  }
                }}
              />
            )}
          </div>

          <div className="luxury-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
              <span>Hands-Off Calculation</span>
              <span className="font-mono-tabular text-black">{drill.imaginedSequence}</span>
            </div>
            <p className="text-sm font-extrabold text-black leading-snug">{drill.prompt}</p>

            {visStatus === 'wrong' && (
              <p className="text-xs font-bold text-black">
                Not {visTappedSquare}. Picture the board after the first move and tap the exact landing square.
              </p>
            )}

            {visStatus === 'solved' && (
              <p className="text-xs font-semibold text-zinc-800 leading-relaxed">
                Exact! Target square <strong className="text-black">{drill.targetSquare}</strong> —{' '}
                {drill.explanation}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setVisIdx((i) => (i + 1) % VISUALIZATION_DRILLS.length);
                setVisStatus('calculating');
                setVisTappedSquare(null);
              }}
              className="w-full h-11 rounded-xl obsidian-cta text-white text-xs font-extrabold"
            >
              Next Visualization →
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeLab === 'bosses') {
    return (
      <div className="flex flex-col h-full overflow-hidden bg-white/70">
        <div className="flex items-center justify-between px-4 py-3 bg-white/95 border-b border-black/15 shrink-0">
          <button
            type="button"
            onClick={() => setActiveLab('none')}
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-black min-h-[36px] px-2 -ml-2 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Academy</span>
          </button>
          <h2 className="font-display text-base font-extrabold text-black">Endgame Boss Trials</h2>
          <span className="text-xs font-mono-tabular font-bold text-zinc-600">
            {completedEndgameBosses.length}/{ENDGAME_BOSSES.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-3">
          <div className="rounded-2xl bg-black text-white p-4 space-y-1.5">
            <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-400 font-bold">
              Engine Mastery Gauntlet
            </span>
            <h3 className="font-display text-lg font-extrabold text-white">
              Defeat Classic Endgame Bosses
            </h3>
            <p className="text-xs font-medium text-zinc-300 leading-relaxed">
              Launch direct high-depth duels from Lucena, Philidor, Queen vs Rook, and Two-Bishop checkpoints.
            </p>
          </div>

          {ENDGAME_BOSSES.map((boss) => {
            const cleared = completedEndgameBosses.includes(boss.id);
            return (
              <div key={boss.id} className="luxury-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
                  <span>
                    {boss.subtitle} · Par {boss.parMoves} moves
                  </span>
                  <span className="font-mono-tabular text-black font-extrabold">
                    {cleared ? 'Defeated ✓' : `${boss.opponentElo} ELO`}
                  </span>
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-black">{boss.title}</h4>
                  <p className="text-xs font-medium text-zinc-700 leading-relaxed mt-0.5">
                    {boss.briefing}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartEndgameBoss?.(boss)}
                  className="w-full h-10 rounded-xl obsidian-cta text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>
                    {cleared ? 'Rematch Boss' : `Challenge ${boss.opponentName}`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white/70">
      {/* Top Header */}
      <div className="px-4 pt-3 pb-2.5 bg-white/95 border-b border-black/15 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-black min-h-[36px] px-2 -ml-2 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </button>
          <h2 className="font-display text-base font-extrabold tracking-tight text-black">
            SixtyFour Academy
          </h2>
          <button
            type="button"
            onClick={() => {
              dailyStartRef.current = Date.now();
              setSubTab('daily');
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'daily'
                ? 'bg-black text-white border-black'
                : 'bg-white text-black border-black/20 hover:bg-black hover:text-white'
            }`}
          >
            <Calendar className="w-3 h-3" />
            <span>{todayRecord?.solved ? 'Daily ✓' : 'Daily'}</span>
          </button>
        </div>

        {/* Organized 5-Tab Academy Navigation */}
        <div className="grid grid-cols-5 gap-1 p-1 bg-[#ECECF0] rounded-xl border border-black/12">
          {(
            [
              { id: 'modules', label: 'Path', Icon: Compass },
              { id: 'weakness', label: 'Coach', Icon: Target },
              { id: 'masters', label: 'Masters', Icon: Crown },
              { id: 'puzzles', label: 'Puzzles', Icon: Puzzle },
              { id: 'rush', label: 'Rush', Icon: Zap },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10.5px] font-bold transition-all ${
                  active ? 'bg-black text-white shadow-sm' : 'text-zinc-600 hover:text-black'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Skill Filter Bar for Puzzles & Curriculum Path */}
        {(subTab === 'puzzles' || subTab === 'modules') && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['All', 'Beginner', 'Intermediate', 'Advanced', 'Pro'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => handleSelectFilter(lvl)}
                className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                  levelFilter === lvl
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-zinc-700 border-black/15 hover:border-black/40 hover:text-black'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3.5">
        {/* TAB 1: ORGANIZED CURRICULUM PATH */}
        {subTab === 'modules' && (
          <div className="space-y-4">
            {/* Curriculum Mastery Overview + Adaptive Next Step */}
            <div className="rounded-2xl bg-black text-white p-4 space-y-3 shadow-[0_14px_30px_-8px_rgba(0,0,0,0.45)] border border-white/15">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-400 font-bold">
                    Structured Curriculum
                  </span>
                  <h3 className="font-display text-lg font-extrabold text-white mt-0.5">
                    {curriculumProgress.pct}% Academy Mastery
                  </h3>
                </div>
                <span className="font-mono-tabular text-xs font-bold text-zinc-200">
                  {curriculumProgress.doneItems}/{curriculumProgress.totalItems} Done
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-500"
                  style={{ width: `${Math.max(4, curriculumProgress.pct)}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openLesson(nextCurriculumLesson)}
                  className="h-10 rounded-xl bg-white text-black text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-zinc-200 transition-colors px-2"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Next Lesson</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('weakness')}
                  className="h-10 rounded-xl bg-white/12 border border-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/20 transition-colors px-2"
                >
                  <Target className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {weaknessReport.hasMatchData ? `Fix ${weaknessReport.weakestPiece.label}` : 'Special Coach'}
                  </span>
                </button>
              </div>
            </div>

            {/* Version 2.0 Specialized Training Labs */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('ui', hapticsEnabled, soundEnabled);
                  setActiveLab('traps');
                }}
                className="luxury-card rounded-2xl p-3 text-left hover:border-black/45 transition-all space-y-1"
              >
                <ShieldAlert className="w-4 h-4 text-black" />
                <p className="text-xs font-extrabold text-black leading-tight">Traps Lab</p>
                <p className="text-[10px] font-mono-tabular font-bold text-zinc-500">
                  {completedTraps.length}/{TRAP_SCENARIOS.length} Cleared
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('ui', hapticsEnabled, soundEnabled);
                  setVisStatus('calculating');
                  setVisTappedSquare(null);
                  setActiveLab('visualization');
                }}
                className="luxury-card rounded-2xl p-3 text-left hover:border-black/45 transition-all space-y-1"
              >
                <Eye className="w-4 h-4 text-black" />
                <p className="text-xs font-extrabold text-black leading-tight">Visualize</p>
                <p className="text-[10px] font-mono-tabular font-bold text-zinc-500">
                  {visualizationSolved} Solved
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('ui', hapticsEnabled, soundEnabled);
                  setActiveLab('bosses');
                }}
                className="luxury-card rounded-2xl p-3 text-left hover:border-black/45 transition-all space-y-1"
              >
                <Swords className="w-4 h-4 text-black" />
                <p className="text-xs font-extrabold text-black leading-tight">Endgames</p>
                <p className="text-[10px] font-mono-tabular font-bold text-zinc-500">
                  {completedEndgameBosses.length}/{ENDGAME_BOSSES.length} Bosses
                </p>
              </button>
            </div>

            {/* 4-Stage Structured Modules */}
            {TRAINING_MODULES.filter((m) =>
              levelFilter === 'All' ? true : m.level === levelFilter
            ).map((mod, stageIdx) => {
              const doneInMod = mod.lessons.filter((l) => completedLessons.includes(l.id)).length;
              const modPct = Math.round((doneInMod / Math.max(1, mod.lessons.length)) * 100);
              return (
                <div key={mod.id} className="luxury-card rounded-2xl p-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500 mb-1">
                      <span className="uppercase tracking-wider text-black">
                        Stage 0{stageIdx + 1} · {mod.level}
                      </span>
                      <span className="font-mono-tabular text-black">
                        {doneInMod}/{mod.lessons.length} ({modPct}%)
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-black">{mod.title}</h3>
                    <p className="text-xs font-medium text-zinc-600 mt-0.5">{mod.subtitle}</p>
                    <div className="h-1.5 w-full rounded-full bg-zinc-200 overflow-hidden mt-2">
                      <div
                        className="h-full bg-black transition-all duration-300"
                        style={{ width: `${modPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {mod.lessons.map((lesson) => {
                      const done = completedLessons.includes(lesson.id);
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => openLesson(lesson)}
                          className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                            done
                              ? 'bg-white border-black/25 hover:border-black'
                              : 'bg-[#F6F6F8] hover:bg-zinc-200/75 border-black/10'
                          }`}
                        >
                          <div className="min-w-0 pr-3">
                            <p className="text-xs font-bold text-black truncate">{lesson.title}</p>
                            <p className="text-[11px] font-medium text-zinc-600 truncate mt-0.5">
                              {lesson.summary}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-extrabold shrink-0 font-mono-tabular ${
                              done ? 'text-black' : 'text-zinc-600'
                            }`}
                          >
                            {done ? 'Done ✓' : 'Train →'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: SPECIAL WEAKNESS TEACHING STUDIO */}
        {subTab === 'weakness' && (
          <div className="space-y-4">
            {/* Hero Diagnosis Card */}
            <div className="rounded-2xl bg-black text-white p-4 space-y-3 shadow-[0_14px_30px_-8px_rgba(0,0,0,0.45)] border border-white/15">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-400 font-bold">
                    Personal Weakness Coach
                  </span>
                  <h3 className="font-display text-lg font-extrabold text-white mt-0.5">
                    {weaknessReport.topWeaknessTitle}
                  </h3>
                  <p className="text-xs font-medium text-zinc-300 mt-0.5">
                    {weaknessReport.topWeaknessSubtitle}
                  </p>
                </div>
                {weaknessReport.hasMatchData && (
                  <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/20 p-1.5 shrink-0">
                    <ChessPiece2D
                      type={weaknessReport.weakestPiece.piece}
                      color="w"
                      styleId={pieceStyle}
                      luxuryFinish={luxuryFinish}
                    />
                  </div>
                )}
              </div>

              <p className="text-xs font-medium text-zinc-200 leading-relaxed border-t border-white/15 pt-2.5">
                {weaknessReport.coachingAdvice}
              </p>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => openLessonById(weaknessReport.recommendedLessonId)}
                  className="h-10 rounded-xl bg-white text-black text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-zinc-200 transition-colors px-2"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Special Lesson</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubTab('rush');
                    startRushSession({
                      key: weaknessReport.recommendedAxisKey,
                      label: weaknessReport.recommendedAxisLabel,
                    });
                  }}
                  className="h-10 rounded-xl bg-white/12 border border-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/20 transition-colors px-2"
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">60s {weaknessReport.recommendedAxisLabel}</span>
                </button>
              </div>
            </div>

            {/* Interactive Blunder Repair Board (From Player's Own Games) */}
            {activeWeakDrill ? (
              <div className="luxury-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-500 font-bold block">
                      Fix Your Own Mistake · {weakDrillIdx + 1}/{weaknessReport.weakPositions.length}
                    </span>
                    <h4 className="text-xs font-extrabold text-black mt-0.5">
                      Move {activeWeakDrill.moveNumber} vs {activeWeakDrill.opponentName} · Played{' '}
                      <span className="underline">{activeWeakDrill.mistakeSan}</span> ({activeWeakDrill.quality})
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWeakDrillShowHint((h) => !h)}
                    className="px-2.5 py-1 rounded-lg bg-[#F2F2F5] border border-black/12 text-[11px] font-bold text-black shrink-0"
                  >
                    {weakDrillShowHint ? 'Hide Hint' : 'Hint'}
                  </button>
                </div>

                <div className="w-full max-w-[360px] mx-auto">
                  {visualMode === '3d' ? (
                    <Board3D
                      fen={weakDrillFen || activeWeakDrill.fenBefore}
                      orientation={activeWeakDrill.playerColor}
                      pieceStyle={pieceStyle}
                      luxuryFinish={luxuryFinish}
                      cameraPreset={cameraPreset}
                      interactive={weakDrillStatus !== 'solved'}
                      highlightSquares={
                        weakDrillShowHint
                          ? [activeWeakDrill.bestMoveFrom, activeWeakDrill.bestMoveTo]
                          : []
                      }
                      onMove={handleWeakDrillMove}
                    />
                  ) : (
                    <Board2D
                      fen={weakDrillFen || activeWeakDrill.fenBefore}
                      orientation={activeWeakDrill.playerColor}
                      pieceStyle={pieceStyle}
                      luxuryFinish={luxuryFinish}
                      showCoordinates={showCoordinates}
                      interactive={weakDrillStatus !== 'solved'}
                      highlightSquares={
                        weakDrillShowHint
                          ? [activeWeakDrill.bestMoveFrom, activeWeakDrill.bestMoveTo]
                          : []
                      }
                      onMove={handleWeakDrillMove}
                    />
                  )}
                </div>

                <div className="space-y-2">
                  {weakDrillStatus === 'solved' ? (
                    <p className="text-xs font-bold text-black">
                      Corrected with {activeWeakDrill.betterSan}! {activeWeakDrill.comment}
                    </p>
                  ) : weakDrillStatus === 'wrong' ? (
                    <p className="text-xs font-bold text-black">
                      Not the strongest move. Find a sharper move than {activeWeakDrill.mistakeSan} (tap Hint if needed).
                    </p>
                  ) : (
                    <p className="text-xs font-semibold text-zinc-700">
                      Find the engine-best move ({activeWeakDrill.phase} repair).
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setWeakDrillFen(activeWeakDrill.fenBefore);
                        setWeakDrillStatus('solving');
                        setWeakDrillShowHint(false);
                      }}
                      className="h-10 rounded-xl bg-[#F3F3F6] border border-black/12 text-xs font-bold text-black"
                    >
                      Reset Position
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setWeakDrillIdx((i) => (i + 1) % weaknessReport.weakPositions.length)
                      }
                      className="h-10 rounded-xl bg-black text-white text-xs font-bold"
                    >
                      Next Mistake →
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="luxury-card rounded-2xl p-4">
                <h4 className="text-xs font-extrabold text-black">Custom Mistake Trainer</h4>
                <p className="text-xs font-medium text-zinc-600 mt-1 leading-relaxed">
                  Once you finish a match with inaccuracies or blunders, SixtyFour automatically queues those exact board positions here so you can replay and master them.
                </p>
              </div>
            )}

            {/* Curated Piece Mastery Special Teaching */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <h4 className="text-xs font-extrabold text-black">Piece-Specific Special Teaching</h4>
                <span className="text-[11px] font-bold text-zinc-500">Targeted Drills</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PIECE_CURATED_LESSONS.map((item) => {
                  const stat = weaknessReport.pieceStats.find((s) => s.piece === item.piece);
                  const isWeakest =
                    weaknessReport.hasMatchData &&
                    weaknessReport.weakestPiece.piece === item.piece &&
                    weaknessReport.weakestPiece.errorCount > 0;
                  const done = completedLessons.includes(item.lessonId);
                  return (
                    <button
                      key={item.piece}
                      type="button"
                      onClick={() => openLessonById(item.lessonId)}
                      className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                        isWeakest
                          ? 'bg-black text-white border-black shadow-md'
                          : 'luxury-card text-black hover:border-black/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-8 h-8 rounded-lg bg-white/95 border border-black/15 p-1 shrink-0">
                          <ChessPiece2D
                            type={item.piece}
                            color="b"
                            styleId={pieceStyle}
                            luxuryFinish={luxuryFinish}
                          />
                        </div>
                        <span
                          className={`text-[10.5px] font-mono-tabular font-extrabold ${
                            isWeakest ? 'text-white' : 'text-zinc-600'
                          }`}
                        >
                          {stat && stat.moves > 0 ? `${stat.accuracy}% Acc` : done ? 'Done ✓' : 'Drill'}
                        </span>
                      </div>
                      <div>
                        <p className="text-xs font-extrabold leading-tight">{item.title}</p>
                        <p
                          className={`text-[10.5px] font-medium mt-0.5 leading-snug ${
                            isWeakest ? 'text-zinc-300' : 'text-zinc-600'
                          }`}
                        >
                          {isWeakest ? 'Priority Fix · ' : ''}
                          {item.focus}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: GRANDMASTER MASTERCLASSES */}
        {subTab === 'masters' && (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-zinc-600 px-0.5">
              Organized by discipline: Openings, Critical Brilliancies, and Endgame Precision.
            </p>
            {(['Opening Mastery', 'Critical Moves', 'Endgame Art'] as const).map((cat) => {
              const items = GRANDMASTER_STUDIES.filter((s) => s.category === cat);
              if (items.length === 0) return null;
              return (
                <div key={cat} className="space-y-2">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-black px-0.5">
                    {cat}
                  </h3>
                  {items.map((study) => {
                    const studied = completedMasterclasses.includes(study.id);
                    const criticalCount = study.moves.filter(
                      (m) => m.tag === 'Critical Move' || m.tag === 'Brilliancy'
                    ).length;

                    return (
                      <button
                        key={study.id}
                        type="button"
                        onClick={() => {
                          setActiveStudy(study);
                          setStudyPly(0);
                          triggerHaptic('ui', hapticsEnabled, soundEnabled);
                        }}
                        className="w-full luxury-card rounded-2xl p-4 text-left hover:border-black/40 transition-all space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
                          <span>{study.opening}</span>
                          <span className="font-mono-tabular text-black font-extrabold">
                            {studied ? 'Studied ✓' : `${study.moves.length} moves`}
                          </span>
                        </div>
                        <div>
                          <h4 className="text-sm font-extrabold text-black">{study.title}</h4>
                          <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">
                            {study.players} · {study.event}
                          </p>
                        </div>
                        <p className="text-xs font-medium text-zinc-700 leading-relaxed">{study.summary}</p>
                        <p className="text-[11px] font-extrabold text-black pt-0.5">
                          {criticalCount} key critical moves annotated →
                        </p>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: TACTICAL PUZZLES */}
        {subTab === 'puzzles' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs px-1">
              <div className="text-zinc-700">
                <span className="font-extrabold text-black">{activePuzzle.title}</span>
                <span className="font-semibold text-zinc-500"> · {activePuzzle.theme}</span>
              </div>
              <span className="font-mono-tabular font-bold text-black">Rated {activePuzzle.rating}</span>
            </div>

            <div className="w-full max-w-[380px] mx-auto">
              {visualMode === '3d' ? (
                <Board3D
                  fen={puzzleFen}
                  orientation={new Chess(activePuzzle.fen).turn()}
                  pieceStyle={pieceStyle}
                  luxuryFinish={luxuryFinish}
                  cameraPreset={cameraPreset}
                  interactive={puzzleStatus !== 'solved'}
                  lastMove={puzzleLastMove}
                  onMove={handlePuzzleMove}
                />
              ) : (
                <Board2D
                  fen={puzzleFen}
                  orientation={new Chess(activePuzzle.fen).turn()}
                  pieceStyle={pieceStyle}
                  luxuryFinish={luxuryFinish}
                  showCoordinates={showCoordinates}
                  interactive={puzzleStatus !== 'solved'}
                  lastMove={puzzleLastMove}
                  onMove={handlePuzzleMove}
                />
              )}
            </div>

            <div className="luxury-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-zinc-600 font-semibold">
                <span>
                  Puzzle ELO <strong className="text-black font-mono-tabular">{puzzleElo}</strong> · Solved{' '}
                  <strong className="text-black font-mono-tabular">{puzzlesSolved}</strong> · Streak{' '}
                  <strong className="text-black font-mono-tabular">{puzzleStreak}</strong>
                </span>
                <span className="text-black font-extrabold">
                  {new Chess(puzzleFen).turn() === 'w' ? 'White to move' : 'Black to move'}
                </span>
              </div>

              {puzzleStatus === 'wrong' && (
                <p className="text-xs font-bold text-black">
                  Not quite—look for a forcing check, capture, or tactical motif.
                </p>
              )}

              {puzzleStatus === 'solved' && (
                <p className="text-xs font-semibold text-zinc-800 leading-relaxed">
                  Solved! {activePuzzle.explanation}
                </p>
              )}

              {showPuzzleHint && puzzleStatus !== 'solved' && (
                <p className="text-xs font-semibold text-zinc-700 leading-relaxed border-t border-black/10 pt-2">
                  Hint: {activePuzzle.hintText}
                </p>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPuzzleHint((h) => !h)}
                  className="h-10 rounded-xl bg-[#F2F2F5] border border-black/12 text-xs font-bold text-black hover:bg-zinc-200 flex items-center justify-center gap-1.5"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Hint</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadPuzzle(activePuzzle)}
                  className="h-10 rounded-xl bg-[#F2F2F5] border border-black/12 text-xs font-bold text-black hover:bg-zinc-200 flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (puzzleIdx + 1) % filteredPuzzles.length;
                    setPuzzleIdx(nextIdx);
                    loadPuzzle(filteredPuzzles[nextIdx]);
                  }}
                  className="h-10 rounded-xl bg-black text-white text-xs font-bold hover:bg-zinc-800 transition-colors"
                >
                  Next Puzzle
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: 90-SECOND PUZZLE RUSH & 60-SECOND AXIS FIX */}
        {subTab === 'rush' && (
          <div className="space-y-3">
            {rushPhase === 'ready' && (
              <div className="luxury-card rounded-2xl p-5 space-y-4">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500 font-bold">
                    Offline Adrenaline Sprint
                  </span>
                  <h3 className="font-display text-2xl font-extrabold text-black mt-1">
                    90-Second Puzzle Rush
                  </h3>
                  <p className="text-xs font-medium text-zinc-700 leading-relaxed mt-1.5">
                    Solve as many tactical positions as possible in 90 seconds. Clean first-try solves build a{' '}
                    <strong className="text-black">1× → 2× → 4× → 8×</strong> combo multiplier. Score 5+ to unlock Frosted Quartz.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="rounded-xl bg-[#F5F5F7] border border-black/12 p-3">
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-zinc-500 font-bold">
                      Personal Best
                    </span>
                    <span className="block text-xl font-mono-tabular font-extrabold text-black mt-0.5">
                      {rushBestScore}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#F5F5F7] border border-black/12 p-3">
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-zinc-500 font-bold">
                      Max Multiplier
                    </span>
                    <span className="block text-xl font-mono-tabular font-extrabold text-black mt-0.5">
                      8×
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => startRushSession(null)}
                  className="w-full h-12 rounded-2xl obsidian-cta text-white text-xs font-extrabold tracking-wide flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  <span>Start 90-Second Rush</span>
                </button>
              </div>
            )}

            {rushPhase === 'running' && (
              <>
                <div className="flex items-center justify-between luxury-card rounded-2xl px-4 py-2.5">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-500 font-bold block">
                      {rushAxis ? `${rushAxis.label} · 60s Fix` : 'Puzzle Rush'}
                    </span>
                    <span className="text-xs font-extrabold text-black">
                      {activeRushPuzzle.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="block text-[10px] font-bold text-zinc-500">
                        Score · {rushCombo}×
                      </span>
                      <span className="text-base font-mono-tabular font-extrabold text-black">
                        {rushScore}
                      </span>
                    </div>
                    <div
                      className={`px-3 py-1.5 rounded-xl font-mono-tabular text-sm font-extrabold border ${
                        rushTimeLeft <= 10
                          ? 'bg-black text-white border-black'
                          : 'bg-[#F4F4F7] text-black border-black/15'
                      }`}
                    >
                      {rushTimeLeft}s
                    </div>
                  </div>
                </div>

                <div
                  className={`w-full max-w-[380px] mx-auto transition-all ${
                    rushFlash === 'correct'
                      ? 'ring-2 ring-black rounded-2xl'
                      : rushFlash === 'wrong'
                        ? 'ring-2 ring-zinc-400 rounded-2xl'
                        : ''
                  }`}
                >
                  {visualMode === '3d' ? (
                    <Board3D
                      fen={rushFen}
                      orientation={new Chess(activeRushPuzzle.fen).turn()}
                      pieceStyle={pieceStyle}
                      luxuryFinish={luxuryFinish}
                      cameraPreset={cameraPreset}
                      interactive={true}
                      lastMove={rushLastMove}
                      onMove={handleRushMove}
                    />
                  ) : (
                    <Board2D
                      fen={rushFen}
                      orientation={new Chess(activeRushPuzzle.fen).turn()}
                      pieceStyle={pieceStyle}
                      luxuryFinish={luxuryFinish}
                      showCoordinates={showCoordinates}
                      interactive={true}
                      lastMove={rushLastMove}
                      onMove={handleRushMove}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-zinc-700">
                    {new Chess(rushFen).turn() === 'w' ? 'White to move' : 'Black to move'} · Solved{' '}
                    <strong className="font-mono-tabular text-black">{rushSolvedCount}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRushPhase('done');
                      onRushFinished(rushScoreRef.current);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-black/15 text-xs font-bold text-black flex items-center gap-1"
                  >
                    <Square className="w-3 h-3" />
                    <span>Finish</span>
                  </button>
                </div>
              </>
            )}

            {rushPhase === 'done' && (
              <div className="luxury-card rounded-2xl p-5 text-center space-y-4">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500 font-bold">
                    {rushAxis ? `${rushAxis.label} Axis Complete` : 'Rush Complete'}
                  </span>
                  <p className="text-4xl font-mono-tabular font-extrabold text-black mt-1">
                    {rushScore}
                  </p>
                  <p className="text-xs font-semibold text-zinc-600 mt-1">
                    {rushSolvedCount} puzzles solved · Peak multiplier{' '}
                    <span className="font-mono-tabular font-extrabold text-black">{rushBestCombo}×</span>
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => startRushSession(rushAxis)}
                    className="h-11 rounded-xl obsidian-cta text-white text-xs font-bold"
                  >
                    Run Again
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRushAxis(null);
                      setRushPhase('ready');
                    }}
                    className="h-11 rounded-xl bg-[#F4F4F7] border border-black/12 text-xs font-bold text-black"
                  >
                    Rush Menu
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* DAILY OFFLINE CHECKUP */}
        {subTab === 'daily' && (
          <div className="space-y-3">
            <div className="luxury-card rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-500 font-bold block">
                  Offline Position of the Day · {todayKey}
                </span>
                <h3 className="text-sm font-extrabold text-black mt-0.5">
                  {dailyPuzzle.title} ({dailyPuzzle.rating})
                </h3>
              </div>
              {todayRecord?.solved && (
                <div className="text-right">
                  <span className="block text-[10px] font-bold text-zinc-500">Today Score</span>
                  <span className="text-base font-mono-tabular font-extrabold text-black">
                    {todayRecord.score.toFixed(2)}/10
                  </span>
                </div>
              )}
            </div>

            <div className="w-full max-w-[380px] mx-auto">
              {visualMode === '3d' ? (
                <Board3D
                  fen={dailyFen}
                  orientation={new Chess(dailyPuzzle.fen).turn()}
                  pieceStyle={pieceStyle}
                  luxuryFinish={luxuryFinish}
                  cameraPreset={cameraPreset}
                  interactive={dailyStatus !== 'solved'}
                  lastMove={dailyLastMove}
                  onMove={handleDailyMove}
                />
              ) : (
                <Board2D
                  fen={dailyFen}
                  orientation={new Chess(dailyPuzzle.fen).turn()}
                  pieceStyle={pieceStyle}
                  luxuryFinish={luxuryFinish}
                  showCoordinates={showCoordinates}
                  interactive={dailyStatus !== 'solved'}
                  lastMove={dailyLastMove}
                  onMove={handleDailyMove}
                />
              )}
            </div>

            <div className="luxury-card rounded-2xl p-4 space-y-2">
              {dailyStatus === 'solved' ? (
                <>
                  <div className="flex items-center justify-between text-xs font-extrabold text-black">
                    <span>Daily Checkup Complete</span>
                    <span className="font-mono-tabular">
                      {todayRecord ? `${todayRecord.score.toFixed(2)} / 10.00` : '10.00 / 10.00'}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-zinc-700 leading-relaxed">
                    {dailyPuzzle.explanation}
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-black">
                      {new Chess(dailyPuzzle.fen).turn() === 'w' ? 'White to move' : 'Black to move'}
                    </span>
                    <span className="text-zinc-600 font-mono-tabular font-bold">
                      Mistakes: {dailyWrongCount}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-zinc-700">
                    {dailyStatus === 'wrong'
                      ? `Not the strongest continuation. Hint: ${dailyPuzzle.hintText}`
                      : `Theme: ${dailyPuzzle.theme}. Solve cleanly without mistakes for a 10.00 Daily Grade.`}
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
