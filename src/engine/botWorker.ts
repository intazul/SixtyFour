import { chooseBotMove } from './chessAI';
import { BotOpponent, GameMode } from '../types/chess';

interface BotWorkerRequest {
  requestId: number;
  fen: string;
  opponent: BotOpponent;
  plyCount: number;
  gameMode: GameMode;
}

self.onmessage = (event: MessageEvent<BotWorkerRequest>) => {
  const { requestId, fen, opponent, plyCount, gameMode } = event.data;
  try {
    const move = chooseBotMove(fen, opponent, plyCount, gameMode);
    self.postMessage({ requestId, move });
  } catch {
    self.postMessage({ requestId, move: null });
  }
};
