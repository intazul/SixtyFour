import { Chess, Square } from 'chess.js';
import {
  AnalyzedMove,
  BrainProfile,
  MatchRecord,
  PieceColor,
  PieceType,
} from '../types/chess';
import { analyzeFullGame } from '../engine/chessAI';

export type GamePhaseKey = 'opening' | 'middlegame' | 'endgame';

export interface PieceWeaknessStat {
  piece: PieceType;
  label: string;
  moves: number;
  cleanMoves: number;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
  errorCount: number;
  errorRate: number; // 0..100
  accuracy: number; // 0..100
}

export interface PhaseWeaknessStat {
  phase: GamePhaseKey;
  label: string;
  moves: number;
  errorCount: number;
  accuracy: number;
}

export interface MoveCategoryWeakness {
  key: 'tactical_miss' | 'king_safety' | 'positional_drift' | 'endgame_conversion';
  label: string;
  count: number;
  description: string;
}

export interface WeakPositionDrill {
  id: string;
  matchId: string;
  opponentName: string;
  playerColor: PieceColor;
  moveNumber: number;
  color: PieceColor;
  piece: PieceType;
  phase: GamePhaseKey;
  fenBefore: string;
  mistakeSan: string;
  betterSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  quality: AnalyzedMove['quality'];
  comment: string;
}

export interface WeaknessReport {
  hasMatchData: boolean;
  totalPlayerMoves: number;
  totalErrors: number;
  pieceStats: PieceWeaknessStat[];
  phaseStats: PhaseWeaknessStat[];
  categoryStats: MoveCategoryWeakness[];
  weakestPiece: PieceWeaknessStat;
  weakestPhase: PhaseWeaknessStat;
  topWeaknessTitle: string;
  topWeaknessSubtitle: string;
  coachingAdvice: string;
  recommendedLessonId: string;
  recommendedAxisKey: string;
  recommendedAxisLabel: string;
  weakPositions: WeakPositionDrill[];
}

const PIECE_LABELS: Record<PieceType, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const PIECE_ORDER: PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];

const PIECE_LESSON_MAP: Record<PieceType, string> = {
  p: 'les-queens-gambit',
  n: 'les-fork-pattern',
  b: 'les-bishop-pair',
  r: 'les-rook-7th',
  q: 'les-queen-centralize',
  k: 'les-king-safety',
};

const PIECE_ADVICE_MAP: Record<PieceType, string> = {
  p: 'Your pawn breaks and recaptures are leaking central control. Double-check pawn tension before pushing wing pawns and protect base pawns in the endgame.',
  n: 'Knights require active central outposts (d5/e5/d4/e4) and clean 2-move fork scans. Avoid placing knights on the rim where they lose half their squares.',
  b: 'Watch out for long-diagonal pins, undefended bishops, and trading your strong bishop prematurely. Pair bishops on open diagonals.',
  r: 'Connect rooks early by castling, claim open files, and aim for the 7th rank rather than leaving rooks passive on the back rank.',
  q: 'Avoid bringing your queen out too early or overloading her with defensive duties. Check every square your queen lands on for knight forks and skewers.',
  k: 'Castle early to shield your king in the middlegame, then activate your king boldly toward the center as soon as queens come off.',
};

const PHASE_ADVICE_MAP: Record<GamePhaseKey, string> = {
  opening: 'Focus on rapid minor-piece development, central pawn control (e4/d4), and castling within the first 8 moves.',
  middlegame: 'Before every middlegame move, scan for opponent checks, captures, and hanging pieces—most rating drops happen on tactical oversights.',
  endgame: 'Activate your king, push passed pawns with king support, and place rooks behind passed pawns to convert advantages.',
};

function getPhaseFromPly(ply: number): GamePhaseKey {
  if (ply <= 14) return 'opening';
  if (ply <= 44) return 'middlegame';
  return 'endgame';
}

function getPieceForMove(mv: AnalyzedMove): PieceType {
  try {
    const c = new Chess(mv.fenBefore);
    const p = c.get(mv.from as Square);
    if (p) return p.type;
  } catch {
    // Fallback to SAN inspection
  }
  const ch = mv.san[0];
  if (ch === 'N') return 'n';
  if (ch === 'B') return 'b';
  if (ch === 'R') return 'r';
  if (ch === 'Q') return 'q';
  if (ch === 'K' || ch === 'O') return 'k';
  return 'p';
}

export function analyzePlayerWeaknesses(
  matches: MatchRecord[],
  brainProfile?: BrainProfile
): WeaknessReport {
  const pieceCounts: Record<
    PieceType,
    { moves: number; clean: number; inaccuracies: number; mistakes: number; blunders: number }
  > = {
    p: { moves: 0, clean: 0, inaccuracies: 0, mistakes: 0, blunders: 0 },
    n: { moves: 0, clean: 0, inaccuracies: 0, mistakes: 0, blunders: 0 },
    b: { moves: 0, clean: 0, inaccuracies: 0, mistakes: 0, blunders: 0 },
    r: { moves: 0, clean: 0, inaccuracies: 0, mistakes: 0, blunders: 0 },
    q: { moves: 0, clean: 0, inaccuracies: 0, mistakes: 0, blunders: 0 },
    k: { moves: 0, clean: 0, inaccuracies: 0, mistakes: 0, blunders: 0 },
  };

  const phaseCounts: Record<GamePhaseKey, { moves: number; errors: number }> = {
    opening: { moves: 0, errors: 0 },
    middlegame: { moves: 0, errors: 0 },
    endgame: { moves: 0, errors: 0 },
  };

  let tacticalMissCount = 0;
  let kingSafetyCount = 0;
  let positionalDriftCount = 0;
  let endgameConversionCount = 0;
  let totalPlayerMoves = 0;
  let totalErrors = 0;

  const weakPositions: WeakPositionDrill[] = [];

  for (const m of matches.slice(0, 20)) {
    const analysis =
      m.analysis && m.analysis.length > 0
        ? m.analysis
        : m.pgn
          ? analyzeFullGame(m.pgn, m.playerColor).moves
          : [];

    for (const mv of analysis) {
      if (mv.color !== m.playerColor) continue;
      totalPlayerMoves++;

      const piece = getPieceForMove(mv);
      const phase = getPhaseFromPly(mv.ply);
      const pc = pieceCounts[piece];
      pc.moves++;
      phaseCounts[phase].moves++;

      const isError =
        mv.quality === 'Inaccuracy' || mv.quality === 'Mistake' || mv.quality === 'Blunder';

      if (!isError) {
        pc.clean++;
      } else {
        totalErrors++;
        phaseCounts[phase].errors++;
        if (mv.quality === 'Inaccuracy') pc.inaccuracies++;
        else if (mv.quality === 'Mistake') pc.mistakes++;
        else if (mv.quality === 'Blunder') pc.blunders++;

        if (phase === 'endgame') {
          endgameConversionCount++;
        } else if (
          mv.bestMoveSan.includes('+') ||
          mv.bestMoveSan.includes('#') ||
          mv.bestMoveSan.includes('x') ||
          mv.quality === 'Blunder'
        ) {
          tacticalMissCount++;
        } else if (piece === 'k' || mv.comment.toLowerCase().includes('king')) {
          kingSafetyCount++;
        } else {
          positionalDriftCount++;
        }

        if (mv.bestMoveSan && mv.bestMoveSan !== mv.san && weakPositions.length < 8) {
          weakPositions.push({
            id: `${m.id}-${mv.ply}`,
            matchId: m.id,
            opponentName: m.opponentName,
            playerColor: m.playerColor,
            moveNumber: mv.moveNumber,
            color: mv.color,
            piece,
            phase,
            fenBefore: mv.fenBefore,
            mistakeSan: mv.san,
            betterSan: mv.bestMoveSan,
            bestMoveFrom: mv.bestMoveFrom,
            bestMoveTo: mv.bestMoveTo,
            quality: mv.quality,
            comment: mv.comment,
          });
        }
      }
    }
  }

  const pieceStats: PieceWeaknessStat[] = PIECE_ORDER.map((piece) => {
    const c = pieceCounts[piece];
    const errorCount = c.inaccuracies + c.mistakes + c.blunders;
    const weightedErrors = c.inaccuracies * 0.5 + c.mistakes * 1.0 + c.blunders * 1.6;
    const errorRate = c.moves > 0 ? Math.min(100, Math.round((errorCount / c.moves) * 100)) : 0;
    const accuracy =
      c.moves > 0 ? Math.max(0, Math.min(100, Math.round(100 - (weightedErrors / c.moves) * 42))) : 100;

    return {
      piece,
      label: PIECE_LABELS[piece],
      moves: c.moves,
      cleanMoves: c.clean,
      inaccuracies: c.inaccuracies,
      mistakes: c.mistakes,
      blunders: c.blunders,
      errorCount,
      errorRate,
      accuracy,
    };
  });

  const phaseLabels: Record<GamePhaseKey, string> = {
    opening: 'Opening',
    middlegame: 'Middlegame',
    endgame: 'Endgame',
  };

  const phaseStats: PhaseWeaknessStat[] = (['opening', 'middlegame', 'endgame'] as GamePhaseKey[]).map(
    (phase) => {
      const c = phaseCounts[phase];
      const accuracy =
        c.moves > 0 ? Math.max(0, Math.min(100, Math.round(((c.moves - c.errors) / c.moves) * 100))) : 100;
      return {
        phase,
        label: phaseLabels[phase],
        moves: c.moves,
        errorCount: c.errors,
        accuracy,
      };
    }
  );

  const hasMatchData = totalPlayerMoves >= 4;

  // Determine weakest piece among pieces with activity
  const activePieces = pieceStats.filter((p) => p.moves >= 2);
  const candidatePieces = activePieces.length > 0 ? activePieces : pieceStats;
  const weakestPiece = [...candidatePieces].sort((a, b) => {
    const scoreA = a.blunders * 3 + a.mistakes * 2 + a.inaccuracies + a.errorRate * 0.15;
    const scoreB = b.blunders * 3 + b.mistakes * 2 + b.inaccuracies + b.errorRate * 0.15;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.accuracy - b.accuracy;
  })[0];

  const activePhases = phaseStats.filter((p) => p.moves >= 2);
  const candidatePhases = activePhases.length > 0 ? activePhases : phaseStats;
  const weakestPhase = [...candidatePhases].sort((a, b) => {
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    return b.errorCount - a.errorCount;
  })[0];

  const categoryStats: MoveCategoryWeakness[] = [
    {
      key: 'tactical_miss',
      label: 'Tactical Blunders & Missed Captures',
      count: tacticalMissCount,
      description: 'Missed forcing checks, forks, pins, or hanging piece captures.',
    },
    {
      key: 'positional_drift',
      label: 'Positional Inaccuracies',
      count: positionalDriftCount,
      description: 'Quiet moves that surrendered central squares or initiative.',
    },
    {
      key: 'endgame_conversion',
      label: 'Endgame Technique Errors',
      count: endgameConversionCount,
      description: 'Slips in king activity, opposition, or passed-pawn races.',
    },
    {
      key: 'king_safety',
      label: 'King Safety & Exposure',
      count: kingSafetyCount,
      description: 'Delayed castling or leaving the king vulnerable to checks.',
    },
  ];

  // Fallback to Brain Profile weakest axis when few matches exist
  const weakestAxis = brainProfile?.axes.reduce((w, curr) =>
    curr.score < w.score ? curr : w
  );

  if (!hasMatchData) {
    const axisKey = weakestAxis?.key ?? 'tactics';
    const axisLabel = weakestAxis?.label ?? 'Tactics';
    return {
      hasMatchData: false,
      totalPlayerMoves,
      totalErrors,
      pieceStats,
      phaseStats,
      categoryStats,
      weakestPiece: pieceStats[1], // Knight default focus
      weakestPhase: phaseStats[0],
      topWeaknessTitle: `Primary Focus: ${axisLabel}`,
      topWeaknessSubtitle: 'Play 1 ranked match to unlock piece-by-piece blunder diagnostics.',
      coachingAdvice:
        weakestAxis?.description ??
        'Complete tactical puzzles and your first ranked match so SixtyFour can pinpoint which pieces and moves need targeted coaching.',
      recommendedLessonId:
        axisKey === 'openings'
          ? 'les-center-control'
          : axisKey === 'endgame'
            ? 'les-opposition'
            : 'les-fork-pattern',
      recommendedAxisKey: axisKey,
      recommendedAxisLabel: axisLabel,
      weakPositions: [],
    };
  }

  const pieceHasErrors = weakestPiece.errorCount > 0;
  const phaseHasErrors = weakestPhase.errorCount > 0;

  const topWeaknessTitle = pieceHasErrors
    ? `${weakestPiece.label} Precision (${weakestPiece.accuracy}% Accuracy)`
    : phaseHasErrors
      ? `${weakestPhase.label} Play (${weakestPhase.accuracy}% Accuracy)`
      : 'Elite Clean Play';

  const topWeaknessSubtitle = pieceHasErrors
    ? `${weakestPiece.errorCount} ${weakestPiece.errorCount === 1 ? 'error' : 'errors'} across ${weakestPiece.moves} ${weakestPiece.label.toLowerCase()} moves · ${weakestPhase.label} needs sharpest focus`
    : 'Zero major piece blunders detected in recent matches—sharpen calculation speed next.';

  const coachingAdvice = pieceHasErrors
    ? `${PIECE_ADVICE_MAP[weakestPiece.piece]} ${PHASE_ADVICE_MAP[weakestPhase.phase]}`
    : PHASE_ADVICE_MAP[weakestPhase.phase];

  const recommendedAxisKey =
    weakestPhase.phase === 'opening'
      ? 'openings'
      : weakestPhase.phase === 'endgame'
        ? 'endgame'
        : tacticalMissCount > positionalDriftCount
          ? 'tactics'
          : 'precision';

  const recommendedAxisLabel =
    recommendedAxisKey === 'openings'
      ? 'Openings'
      : recommendedAxisKey === 'endgame'
        ? 'Endgame'
        : recommendedAxisKey === 'tactics'
          ? 'Tactics'
          : 'Precision';

  const recommendedLessonId =
    weakestPhase.phase === 'endgame'
      ? 'les-opposition'
      : PIECE_LESSON_MAP[weakestPiece.piece];

  return {
    hasMatchData: true,
    totalPlayerMoves,
    totalErrors,
    pieceStats,
    phaseStats,
    categoryStats,
    weakestPiece,
    weakestPhase,
    topWeaknessTitle,
    topWeaknessSubtitle,
    coachingAdvice,
    recommendedLessonId,
    recommendedAxisKey,
    recommendedAxisLabel,
    weakPositions,
  };
}
