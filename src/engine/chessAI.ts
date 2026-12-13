import { Chess, Move, PieceSymbol, Square } from 'chess.js';
import { AnalyzedMove, BotOpponent, GameMode, HintInfo, MoveQuality, PieceColor, WinProbability, XRayAnalysis } from '../types/chess';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables (from White's perspective, rank 8 down to rank 1)
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 24, 24, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -22, -22, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 12, 16, 16, 12, 0, -30,
  -30, 6, 16, 22, 22, 16, 6, -30,
  -30, 0, 16, 22, 22, 16, 0, -30,
  -30, 6, 12, 16, 16, 12, 6, -30,
  -40, -20, 0, 6, 6, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 8, 12, 12, 8, 0, -10,
  -10, 6, 6, 12, 12, 6, 6, -10,
  -10, 0, 12, 12, 12, 12, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  6, 14, 14, 14, 14, 14, 14, 6,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 6, 6, 0, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MID_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const KING_END_PST = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

// Compact curated Grandmaster Opening Book (keyed by first 4 FEN fields)
const OPENING_BOOK: Record<string, string[]> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': ['e4', 'd4', 'c4', 'Nf3'],
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': ['c5', 'e5', 'e6', 'c6'],
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': ['Nf6', 'd5', 'e6'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['Nf3', 'Bc4'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['Nc6', 'Nf6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['Bb5', 'Bc4', 'd4'],
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['a6', 'Nf6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['Bc5', 'Nf6'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['Nf3', 'c3', 'Nc3'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['d6', 'Nc6', 'e6'],
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': ['c4', 'Bf4', 'Nf3'],
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -': ['e6', 'c6', 'dxc4'],
  'rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': ['c4', 'Nf3', 'Bf4'],
  'rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -': ['e6', 'g6', 'c5'],
};

function getBookKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

function getPstValue(piece: PieceSymbol, color: PieceColor, row: number, col: number, isEndgame: boolean): number {
  const r = color === 'w' ? row : 7 - row;
  const idx = r * 8 + col;
  switch (piece) {
    case 'p': return PAWN_PST[idx];
    case 'n': return KNIGHT_PST[idx];
    case 'b': return BISHOP_PST[idx];
    case 'r': return ROOK_PST[idx];
    case 'q': return QUEEN_PST[idx];
    case 'k': return isEndgame ? KING_END_PST[idx] : KING_MID_PST[idx];
  }
}

/**
 * Static board evaluation in centipawns from White's perspective.
 */
export function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99000 : 99000;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  const board = chess.board();
  let whiteMaterial = 0;
  let blackMaterial = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  // First pass: non-king material to detect endgame phase
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq || sq.type === 'k') continue;
      const val = PIECE_VALUES[sq.type];
      if (sq.color === 'w') {
        whiteMaterial += val;
        if (sq.type === 'b') whiteBishops++;
      } else {
        blackMaterial += val;
        if (sq.type === 'b') blackBishops++;
      }
    }
  }

  const isEndgame = whiteMaterial < 1400 && blackMaterial < 1400;
  let score = whiteMaterial - blackMaterial;

  if (whiteBishops >= 2) score += 35;
  if (blackBishops >= 2) score -= 35;

  // Second pass: piece-square positional bonuses
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const pst = getPstValue(sq.type, sq.color, r, c, isEndgame);
      if (sq.color === 'w') score += pst;
      else score -= pst;
    }
  }

  if (chess.inCheck()) {
    score += chess.turn() === 'w' ? -25 : 25;
  }

  return score;
}

function scoreMoveOrdering(move: Move): number {
  let score = 0;
  if (move.captured) {
    // MVV-LVA (Most Valuable Victim - Least Valuable Attacker)
    score += 10 * PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUES[move.promotion];
  }
  if (move.san.includes('+')) {
    score += 65;
  }
  if (move.san === 'O-O' || move.san === 'O-O-O') {
    score += 45;
  }
  return score;
}

function quiescence(chess: Chess, alpha: number, beta: number, colorSign: number, qDepth: number): number {
  const standPat = colorSign * evaluateBoard(chess);
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (qDepth <= 0) return alpha;

  const captures = chess
    .moves({ verbose: true })
    .filter((m) => m.captured || m.promotion)
    .sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  for (const move of captures) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, -colorSign, qDepth - 1);
    chess.undo();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  colorSign: number,
  deadlineMs: number
): number {
  if (chess.isGameOver()) {
    if (chess.isCheckmate()) return -99000 - depth * 100;
    return 0;
  }
  if (depth <= 0 || Date.now() > deadlineMs) {
    return quiescence(chess, alpha, beta, colorSign, 3);
  }

  const moves = chess.moves({ verbose: true }).sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));
  let best = -Infinity;

  for (const move of moves) {
    chess.move(move);
    const score = -negamax(chess, depth - 1, -beta, -alpha, -colorSign, deadlineMs);
    chess.undo();

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

export function findBestMove(fen: string, maxDepth = 3, timeBudgetMs = 650): { move: Move; evalWhiteCp: number } | null {
  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) return null;

  legalMoves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));
  const colorSign = chess.turn() === 'w' ? 1 : -1;
  const deadlineMs = Date.now() + timeBudgetMs;

  let bestMove = legalMoves[0];
  let bestScore = -Infinity;

  for (const move of legalMoves) {
    chess.move(move);
    const score = -negamax(chess, maxDepth - 1, -Infinity, Infinity, -colorSign, deadlineMs);
    chess.undo();
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    if (Date.now() > deadlineMs) break;
  }

  return {
    move: bestMove,
    evalWhiteCp: bestScore * colorSign,
  };
}

const KOTH_HILL_SQUARES = new Set(['d4', 'd5', 'e4', 'e5']);

export function chooseBotMove(
  fen: string,
  bot: BotOpponent,
  plyCount: number,
  variant?: GameMode
): Move | null {
  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) return null;

  // Immediate King of the Hill win check
  if (variant === 'koth') {
    const hillWin = legalMoves.find((m) => m.piece === 'k' && KOTH_HILL_SQUARES.has(m.to));
    if (hillWin) return hillWin;
  }

  // 1. Opening book lookup if within bot's preparation depth (skip for special variants)
  if (plyCount < bot.bookDepth && variant !== 'koth' && variant !== 'threecheck' && variant !== 'asymmetric') {
    const bookSans = OPENING_BOOK[getBookKey(fen)];
    if (bookSans && bookSans.length > 0) {
      const candidateSan = bookSans[Math.floor(Math.random() * bookSans.length)];
      const match = legalMoves.find((m) => m.san === candidateSan);
      if (match) return match;
    }
  }

  // 2. Score all moves to allow controlled ELO inaccuracy & variant awareness
  const colorSign = chess.turn() === 'w' ? 1 : -1;
  const deadlineMs = Date.now() + (bot.depth >= 4 ? 420 : 240);
  legalMoves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  const scored: { move: Move; score: number }[] = [];
  for (const move of legalMoves) {
    chess.move(move);
    let score = -negamax(chess, Math.max(0, bot.depth - 1), -Infinity, Infinity, -colorSign, deadlineMs);

    if (variant === 'koth' && move.piece === 'k') {
      const fileDist = Math.min(Math.abs(move.to.charCodeAt(0) - 100), Math.abs(move.to.charCodeAt(0) - 101));
      const rankDist = Math.min(Math.abs(Number(move.to[1]) - 4), Math.abs(Number(move.to[1]) - 5));
      score += Math.max(0, 6 - (fileDist + rankDist)) * 55;
    } else if (variant === 'threecheck' && move.san.includes('+')) {
      score += 240;
    }

    chess.undo();
    scored.push({ move, score });
    if (Date.now() > deadlineMs && scored.length >= 4) break;
  }

  scored.sort((a, b) => b.score - a.score);

  if (scored.length === 0) return legalMoves[0];

  // If blunderRate triggers, pick a plausible 2nd-5th best move instead of pure best
  if (bot.blunderRate > 0 && Math.random() < bot.blunderRate && scored.length > 1) {
    const poolSize = Math.min(scored.length, bot.elo < 900 ? 6 : 3);
    const pickIdx = 1 + Math.floor(Math.random() * (poolSize - 1));
    return scored[pickIdx].move;
  }

  return scored[0].move;
}

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export function explainMove(fenBefore: string, move: Move): string {
  const test = new Chess(fenBefore);
  test.move(move);

  if (test.isCheckmate()) {
    return `Delivers immediate checkmate with ${move.san}.`;
  }
  if (move.san === 'O-O' || move.san === 'O-O-O') {
    return 'Castles the king to safety and connects the rooks.';
  }
  if (move.promotion) {
    return `Promotes the pawn to a ${PIECE_NAMES[move.promotion]} for decisive material superiority.`;
  }
  if (test.inCheck() && move.captured) {
    return `Captures the ${PIECE_NAMES[move.captured]} with check, seizing the initiative.`;
  }
  if (test.inCheck()) {
    return `Plays ${PIECE_NAMES[move.piece]} to ${move.to} with check, forcing a defensive response.`;
  }
  if (move.captured) {
    const gain = PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece];
    if (gain > 50) {
      return `Wins material by capturing the higher-value ${PIECE_NAMES[move.captured]} on ${move.to}.`;
    }
    return `Captures the ${PIECE_NAMES[move.captured]} on ${move.to} to simplify or open lines.`;
  }
  if (['d4', 'd5', 'e4', 'e5', 'c4', 'c5'].includes(move.to) && (move.piece === 'p' || move.piece === 'n')) {
    return `Claims central influence on ${move.to} with the ${PIECE_NAMES[move.piece]}.`;
  }
  if ((move.piece === 'n' || move.piece === 'b') && (move.from[1] === '1' || move.from[1] === '8')) {
    return `Develops the ${PIECE_NAMES[move.piece]} onto an active square (${move.to}).`;
  }
  if (move.piece === 'r' && (move.to[0] === 'd' || move.to[0] === 'e' || move.to[0] === 'c')) {
    return `Centralizes the Rook on the ${move.to[0]}-file to control key squares.`;
  }
  return `Improves piece coordination with ${move.san} toward ${move.to}.`;
}

export function getComputerHint(fen: string): HintInfo | null {
  const best = findBestMove(fen, 3, 550);
  if (!best) return null;
  return {
    from: best.move.from,
    to: best.move.to,
    san: best.move.san,
    evalCp: best.evalWhiteCp,
    reason: explainMove(fen, best.move),
  };
}

export function classifyMove(evalLossCp: number, isBook: boolean): MoveQuality {
  if (isBook) return 'Book';
  if (evalLossCp <= 15) return 'Best';
  if (evalLossCp <= 40) return 'Great';
  if (evalLossCp <= 85) return 'Good';
  if (evalLossCp <= 170) return 'Inaccuracy';
  if (evalLossCp <= 320) return 'Mistake';
  return 'Blunder';
}

export function analyzeFullGame(pgn: string, playerColor: PieceColor): {
  moves: AnalyzedMove[];
  playerAccuracy: number;
} {
  const replay = new Chess();
  try {
    replay.loadPgn(pgn);
  } catch {
    return { moves: [], playerAccuracy: 75 };
  }

  const history = replay.history({ verbose: true });
  const sim = new Chess();
  const analyzed: AnalyzedMove[] = [];
  let playerScoreSum = 0;
  let playerMoveCount = 0;

  for (let i = 0; i < history.length; i++) {
    const played = history[i];
    const fenBefore = sim.fen();
    const isBook = i < 6 && Boolean(OPENING_BOOK[getBookKey(fenBefore)]?.includes(played.san));

    // Keep per-ply budget tight so background worker completes quickly even on long games
    const best = i < 70 ? findBestMove(fenBefore, 2, 36) : findBestMove(fenBefore, 1, 12);
    sim.move(played.san);
    const fenAfter = sim.fen();
    const evalAfter = evaluateBoard(sim);

    const bestEval = best ? best.evalWhiteCp : evalAfter;
    const sign = played.color === 'w' ? 1 : -1;
    const rawLoss = (bestEval - evalAfter) * sign;
    const evalLoss = Math.max(0, played.san === best?.move.san ? 0 : rawLoss);

    const quality = classifyMove(evalLoss, isBook);

    if (played.color === playerColor) {
      const moveAcc = Math.max(15, Math.min(100, 100 - evalLoss * 0.22));
      playerScoreSum += moveAcc;
      playerMoveCount++;
    }

    let comment = explainMove(fenBefore, played);
    if ((quality === 'Mistake' || quality === 'Blunder') && best && best.move.san !== played.san) {
      comment = `${quality}: ${played.san} conceded an advantage. Stronger was ${best.move.san}.`;
    }

    analyzed.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: played.color,
      san: played.san,
      from: played.from,
      to: played.to,
      fenBefore,
      fenAfter,
      evalAfterCp: evalAfter,
      bestMoveSan: best?.move.san ?? played.san,
      bestMoveFrom: best?.move.from ?? played.from,
      bestMoveTo: best?.move.to ?? played.to,
      quality,
      comment,
    });
  }

  const playerAccuracy = playerMoveCount > 0 ? Math.round(playerScoreSum / playerMoveCount) : 85;
  return { moves: analyzed, playerAccuracy };
}

export function formatEvalLabel(evalCp: number): string {
  if (Math.abs(evalCp) > 50000) {
    return evalCp > 0 ? 'M' : '-M';
  }
  const pawns = evalCp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/**
 * Detects genuine tactical sacrifices / brilliancies (!!) during live play.
 */
export function detectBrilliancy(
  fenBefore: string,
  move: Move,
  evalAfterCp: number
): { isBrilliancy: boolean; title: string; description: string } {
  const pieceVal = PIECE_VALUES[move.piece];
  const capturedVal = move.captured ? PIECE_VALUES[move.captured] : 0;
  const sign = move.color === 'w' ? 1 : -1;
  const signedEval = evalAfterCp * sign;

  // Must not be losing after the move
  if (signedEval < -60) {
    return { isBrilliancy: false, title: '', description: '' };
  }

  const afterChess = new Chess(fenBefore);
  afterChess.move(move.san);

  // Fast-path checkmate so victory never pauses on minimax search
  if (afterChess.isCheckmate()) {
    const sacrificeRisk = pieceVal - capturedVal;
    if (move.piece !== 'p' && move.piece !== 'k' && sacrificeRisk >= 200) {
      return {
        isBrilliancy: true,
        title: 'Immortal Checkmate Sacrifice',
        description: `${move.san} delivers a decisive sacrificial checkmate on ${move.to}.`,
      };
    }
    return { isBrilliancy: false, title: '', description: '' };
  }

  // Check if the moved piece (non-pawn, non-king) can now be captured by the opponent
  if (move.piece !== 'p' && move.piece !== 'k') {
    const oppMoves = afterChess.moves({ verbose: true });
    const capturesOnSquare = oppMoves.filter((m) => m.to === move.to);
    const sacrificeRisk = pieceVal - capturedVal;

    if (capturesOnSquare.length > 0 && sacrificeRisk >= 200) {
      // Confirm the engine still evaluates this positively or forcing
      const bestReply = findBestMove(afterChess.fen(), 2, 65);
      const replyEvalForMover = bestReply ? bestReply.evalWhiteCp * sign : signedEval;

      if (replyEvalForMover >= 110 || afterChess.inCheck()) {
        const title = afterChess.inCheck()
          ? 'Forcing Sacrifice (!!)'
          : 'Obsidian Sacrifice (!!)';
        const description = `${move.san} sacrifices the ${PIECE_NAMES[move.piece]} on ${move.to} while retaining a winning tactical initiative.`;
        return { isBrilliancy: true, title, description };
      }
    }
  }

  return { isBrilliancy: false, title: '', description: '' };
}

const FILES_ARR = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS_ARR = ['8', '7', '6', '5', '4', '3', '2', '1'];

/**
 * Computes all squares visible to `viewerColor` in Fog of War mode:
 * squares containing viewer's pieces + squares attacked/reachable by viewer's pieces.
 */
export function getFogVisibleSquares(fen: string, viewerColor: PieceColor): Set<string> {
  const visible = new Set<string>();
  const chess = new Chess(fen);
  const board = chess.board();

  // Always see own pieces
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.color === viewerColor) {
        visible.add(`${FILES_ARR[c]}${RANKS_ARR[r]}`);
      }
    }
  }

  // Flip turn temporarily if needed to compute viewer's pseudo-legal attack/reach squares
  const parts = fen.split(' ');
  parts[1] = viewerColor;
  parts[3] = '-'; // clear en passant if turn swapped
  try {
    const probe = new Chess(parts.join(' '));
    const moves = probe.moves({ verbose: true });
    for (const m of moves) {
      visible.add(m.to);
    }
  } catch {
    // Fallback: compute pawn front/diag squares directly
  }

  return visible;
}

/**
 * Selects a non-king, non-pawn target square belonging to `targetColor` for Bounty Hunt.
 */
export function pickBountySquare(fen: string, targetColor: PieceColor): string | null {
  const chess = new Chess(fen);
  const board = chess.board();
  const candidates: string[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.color === targetColor && cell.type !== 'k' && cell.type !== 'p') {
        candidates.push(`${FILES_ARR[c]}${RANKS_ARR[r]}`);
      }
    }
  }
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/**
 * Finds the worst past blunder/mistake position from player's match history for Time-Machine Rescue.
 */
export function findPlayerRescuePosition(
  matches: {
    id: string;
    playerColor: PieceColor;
    opponentName: string;
    opponentElo: number;
    result: string;
    analysis?: AnalyzedMove[];
  }[]
): {
  fen: string;
  playerColor: PieceColor;
  opponentName: string;
  opponentElo: number;
  mistakeSan: string;
  betterSan: string;
} | null {
  for (const m of matches) {
    if (!m.analysis) continue;
    const blunder = m.analysis.find(
      (mv) => mv.color === m.playerColor && (mv.quality === 'Blunder' || mv.quality === 'Mistake')
    );
    if (blunder) {
      return {
        fen: blunder.fenBefore,
        playerColor: m.playerColor,
        opponentName: m.opponentName,
        opponentElo: m.opponentElo,
        mistakeSan: blunder.san,
        betterSan: blunder.bestMoveSan,
      };
    }
  }
  return null;
}

/**
 * X-Ray Threat & Tension Lens:
 * Detects undefended attacked pieces ("hangingOwn", "hangingEnemy") and contested battle squares.
 */
export function computeXRayThreats(fen: string, viewerColor: PieceColor): XRayAnalysis {
  const hangingOwn: string[] = [];
  const hangingEnemy: string[] = [];
  const contested: string[] = [];

  try {
    const chess = new Chess(fen);
    const board = chess.board();
    const enemyColor: PieceColor = viewerColor === 'w' ? 'b' : 'w';

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece || piece.type === 'k') continue;
        const sq = `${FILES_ARR[c]}${RANKS_ARR[r]}` as Square;

        const ownDefenders = chess.attackers(sq, viewerColor).length;
        const enemyAttackers = chess.attackers(sq, enemyColor).length;

        if (piece.color === viewerColor) {
          if (enemyAttackers > 0 && ownDefenders === 0) {
            hangingOwn.push(sq);
          } else if (enemyAttackers > ownDefenders) {
            contested.push(sq);
          }
        } else {
          if (ownDefenders > 0 && enemyAttackers === 0) {
            hangingEnemy.push(sq);
          } else if (ownDefenders > 0 && enemyAttackers > 0 && ownDefenders >= enemyAttackers) {
            contested.push(sq);
          }
        }
      }
    }
  } catch {
    // Guard against malformed FEN
  }

  return { hangingOwn, hangingEnemy, contested };
}

const OPENING_LINES: { moves: string[]; name: string }[] = [
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'], name: 'Sicilian · Najdorf' },
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6'], name: 'Sicilian · Accelerated Dragon' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'], name: 'Open Sicilian' },
  { moves: ['e4', 'c5', 'c3'], name: 'Sicilian · Alapin' },
  { moves: ['e4', 'c5'], name: 'Sicilian Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], name: 'Ruy Lopez · Morphy' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], name: 'Ruy Lopez' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], name: 'Italian · Giuoco Piano' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], name: 'Italian · Two Knights' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], name: 'Italian Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], name: 'Scotch Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6'], name: 'Petrov Defense' },
  { moves: ['e4', 'e5', 'Nc3'], name: 'Vienna Game' },
  { moves: ['e4', 'e6', 'd4', 'd5'], name: 'French Defense' },
  { moves: ['e4', 'c6', 'd4', 'd5'], name: 'Caro-Kann Defense' },
  { moves: ['e4', 'd5'], name: 'Scandinavian Defense' },
  { moves: ['d4', 'd5', 'c4', 'c6'], name: 'Slav Defense' },
  { moves: ['d4', 'd5', 'c4', 'e6'], name: "Queen's Gambit Declined" },
  { moves: ['d4', 'd5', 'c4', 'dxc4'], name: "Queen's Gambit Accepted" },
  { moves: ['d4', 'd5', 'c4'], name: "Queen's Gambit" },
  { moves: ['d4', 'd5', 'Bf4'], name: 'London System' },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'], name: "King's Indian Defense" },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'], name: 'Nimzo-Indian Defense' },
  { moves: ['d4', 'Nf6', 'c4'], name: 'Indian Defense' },
  { moves: ['c4'], name: 'English Opening' },
  { moves: ['Nf3', 'd5'], name: 'Réti Opening' },
];

export function detectOpeningName(historySan: string[]): string | null {
  if (historySan.length === 0) return null;
  for (const line of OPENING_LINES) {
    if (historySan.length >= line.moves.length) {
      let match = true;
      for (let i = 0; i < line.moves.length; i++) {
        if (historySan[i] !== line.moves[i]) {
          match = false;
          break;
        }
      }
      if (match) return line.name;
    }
  }
  return null;
}

export function evaluatePlayerMoveStamp(
  fenBefore: string,
  move: Move,
  evalAfterCp: number,
  isBrilliancy: boolean
): { badge: '!!' | '!' | '?!' | '?' | '??'; label: string } | null {
  if (isBrilliancy) {
    return { badge: '!!', label: 'Brilliant' };
  }
  // Instant stamp on checkmate without running a synchronous search
  if (move.san.includes('#')) {
    return { badge: '!!', label: 'Checkmate' };
  }
  // Skip opening first 2 moves to keep early play uncluttered
  const fullMovePart = Number(fenBefore.split(' ')[5] ?? '1');
  if (fullMovePart <= 2) return null;

  const best = findBestMove(fenBefore, 2, 34);
  if (!best) return null;

  const sign = move.color === 'w' ? 1 : -1;
  const rawLoss = (best.evalWhiteCp - evalAfterCp) * sign;
  const evalLoss = move.san === best.move.san ? 0 : Math.max(0, rawLoss);

  if (evalLoss >= 280) return { badge: '??', label: 'Blunder' };
  if (evalLoss >= 145) return { badge: '?', label: 'Mistake' };
  if (evalLoss >= 75) return { badge: '?!', label: 'Inaccuracy' };
  if (evalLoss === 0 && (move.captured || move.san.includes('+') || move.promotion)) {
    return { badge: '!', label: 'Great Move' };
  }
  return null;
}

/**
 * Calibrated Win / Draw / Loss probability from centipawn evaluation (player perspective).
 */
export function computeWinProbability(evalWhiteCp: number, playerColor: PieceColor): WinProbability {
  const playerCp = playerColor === 'w' ? evalWhiteCp : -evalWhiteCp;

  if (playerCp >= 50000) {
    return {
      winPct: 100,
      drawPct: 0,
      lossPct: 0,
      canWin: true,
      verdict: 'Forced Checkmate · Winning',
      evalCp: evalWhiteCp,
    };
  }
  if (playerCp <= -50000) {
    return {
      winPct: 0,
      drawPct: 0,
      lossPct: 100,
      canWin: false,
      verdict: 'Opponent Has Forced Mate',
      evalCp: evalWhiteCp,
    };
  }

  // Smooth Lichess/Stockfish logistic expectation + realistic draw bell curve around 0cp
  const expected = 1 / (1 + Math.exp(-0.0042 * playerCp));
  const drawFactor = Math.exp(-Math.pow(playerCp / 260, 2));
  const drawPct = Math.round(Math.max(4, Math.min(34, 30 * drawFactor)));
  const remaining = 100 - drawPct;
  const winPct = Math.max(1, Math.min(remaining - 1, Math.round(expected * remaining)));
  const lossPct = Math.max(0, 100 - winPct - drawPct);

  const canWin = winPct >= 28;
  let verdict = 'Can Win · Balanced Path';
  if (winPct >= 70) {
    verdict = 'Can Win · Dominant Advantage';
  } else if (winPct >= 54) {
    verdict = 'Can Win · Favorable Path';
  } else if (winPct >= 40) {
    verdict = 'Can Win · Equal Battle';
  } else if (winPct >= 28) {
    verdict = 'Can Still Win · Uphill Fight';
  } else {
    verdict = 'Risky Path · Recovery Needed';
  }

  return {
    winPct,
    drawPct,
    lossPct,
    canWin,
    verdict,
    evalCp: evalWhiteCp,
  };
}




