import type { Move } from 'chess.js';
import {
  analyzeFullGame,
  chooseBotMove,
  detectBrilliancy,
  evaluatePlayerMoveStamp,
  findBestMove,
} from './chessAI';
import { BotOpponent, GameMode, PieceColor } from '../types/chess';

type BotWorkerRequest =
  | {
      type?: 'botMove';
      requestId: number;
      fen: string;
      opponent: BotOpponent;
      plyCount: number;
      gameMode: GameMode;
    }
  | {
      type: 'analyzeGame';
      requestId: number;
      pgn: string;
      playerColor: PieceColor;
    }
  | {
      type: 'evalPosition';
      requestId: number;
      fen: string;
    }
  | {
      type: 'evaluatePlayerMove';
      requestId: number;
      fenBefore: string;
      move: Move;
      evalAfterCp: number;
    };

self.onmessage = (event: MessageEvent<BotWorkerRequest>) => {
  const data = event.data;
  try {
    if (data.type === 'analyzeGame') {
      const result = analyzeFullGame(data.pgn, data.playerColor);
      self.postMessage({
        type: 'analyzeGame',
        requestId: data.requestId,
        moves: result.moves,
        playerAccuracy: result.playerAccuracy,
      });
      return;
    }

    if (data.type === 'evalPosition') {
      const best = findBestMove(data.fen, 2, 140);
      self.postMessage({
        type: 'evalPosition',
        requestId: data.requestId,
        bestMove: best
          ? {
              from: best.move.from,
              to: best.move.to,
              san: best.move.san,
            }
          : null,
        evalWhiteCp: best?.evalWhiteCp ?? 0,
      });
      return;
    }

    if (data.type === 'evaluatePlayerMove') {
      const br = detectBrilliancy(data.fenBefore, data.move, data.evalAfterCp);
      const stamp = evaluatePlayerMoveStamp(
        data.fenBefore,
        data.move,
        data.evalAfterCp,
        br.isBrilliancy
      );
      self.postMessage({
        type: 'evaluatePlayerMove',
        requestId: data.requestId,
        brilliancy: br,
        stamp,
      });
      return;
    }

    const move = chooseBotMove(data.fen, data.opponent, data.plyCount, data.gameMode);
    self.postMessage({ type: 'botMove', requestId: data.requestId, move });
  } catch {
    self.postMessage({
      type: data.type ?? 'botMove',
      requestId: data.requestId,
      move: null,
      moves: [],
      playerAccuracy: 85,
      bestMove: null,
      evalWhiteCp: 0,
      brilliancy: { isBrilliancy: false, title: '', description: '' },
      stamp: null,
    });
  }
};
