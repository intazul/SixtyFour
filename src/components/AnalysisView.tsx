import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ArrowLeft, Sparkles } from 'lucide-react';
import {
  AnalyzedMove,
  CameraPreset,
  LuxuryFinishId,
  MatchRecord,
  PieceStyleId,
  VisualMode,
} from '../types/chess';
import { analyzeFullGame, formatEvalLabel } from '../engine/chessAI';
import { Board2D } from './Board2D';
import { Board3D } from './Board3D';

interface AnalysisViewProps {
  match: MatchRecord;
  initialPly?: number;
  pieceStyle: PieceStyleId;
  luxuryFinish?: LuxuryFinishId;
  visualMode: VisualMode;
  cameraPreset: CameraPreset;
  showCoordinates: boolean;
  onBack: () => void;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  match,
  initialPly,
  pieceStyle,
  luxuryFinish = 'obsidian',
  visualMode,
  cameraPreset,
  showCoordinates,
  onBack,
}) => {
  const analysisData = useMemo(() => {
    if (match.analysis && match.analysis.length > 0) {
      return match.analysis;
    }
    return analyzeFullGame(match.pgn, match.playerColor).moves;
  }, [match]);

  const [plyIndex, setPlyIndex] = useState<number>(
    typeof initialPly === 'number' ? initialPly : analysisData.length
  );

  const currentMove: AnalyzedMove | null =
    plyIndex > 0 && plyIndex <= analysisData.length ? analysisData[plyIndex - 1] : null;

  const currentFen = currentMove ? currentMove.fenAfter : START_FEN;
  const currentEval = currentMove ? currentMove.evalAfterCp : 20;

  const showEngineBest =
    currentMove &&
    (currentMove.quality === 'Inaccuracy' ||
      currentMove.quality === 'Mistake' ||
      currentMove.quality === 'Blunder') &&
    currentMove.bestMoveSan !== currentMove.san;

  const hintForBoard =
    showEngineBest && currentMove
      ? {
          from: currentMove.bestMoveFrom,
          to: currentMove.bestMoveTo,
          san: currentMove.bestMoveSan,
          evalCp: currentMove.evalAfterCp,
          reason: currentMove.comment,
        }
      : null;

  const summaryCounts = useMemo(() => {
    const counts = { Best: 0, Great: 0, Good: 0, Inaccuracy: 0, Mistake: 0, Blunder: 0 };
    for (const m of analysisData) {
      if (m.color !== match.playerColor) continue;
      if (m.quality === 'Book' || m.quality === 'Best') counts.Best++;
      else if (m.quality in counts) counts[m.quality as keyof typeof counts]++;
    }
    return counts;
  }, [analysisData, match.playerColor]);

  const chartPoints = useMemo(() => {
    if (analysisData.length === 0) return '';
    const pts = analysisData.map((m, idx) => {
      const x = (idx / Math.max(1, analysisData.length - 1)) * 100;
      const clamped = Math.max(-600, Math.min(600, m.evalAfterCp));
      const y = 50 - (clamped / 600) * 44;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `0,50 ${pts.join(' ')} 100,50`;
  }, [analysisData]);

  const matchReel = useMemo(() => {
    if (analysisData.length === 0) return [];
    const moments: { ply: number; tag: string; title: string; moveLabel: string; evalLabel: string }[] = [];
    const usedPlys = new Set<number>();

    const pushMoment = (mv: AnalyzedMove, tag: string, title: string) => {
      if (usedPlys.has(mv.ply)) return;
      usedPlys.add(mv.ply);
      moments.push({
        ply: mv.ply,
        tag,
        title,
        moveLabel: `${mv.moveNumber}${mv.color === 'w' ? '. ' : '... '}${mv.san}`,
        evalLabel: formatEvalLabel(mv.evalAfterCp),
      });
    };

    let swingMove: AnalyzedMove | null = null;
    let maxSwing = -1;
    for (let i = 0; i < analysisData.length; i++) {
      const prevEval = i === 0 ? 20 : analysisData[i - 1].evalAfterCp;
      const diff = Math.abs(analysisData[i].evalAfterCp - prevEval);
      if (diff > maxSwing) {
        maxSwing = diff;
        swingMove = analysisData[i];
      }
    }
    if (swingMove) {
      pushMoment(swingMove, 'Turning Point', 'Biggest Eval Swing');
    }

    const criticalMiss = analysisData.find(
      (m) => m.color === match.playerColor && (m.quality === 'Blunder' || m.quality === 'Mistake')
    );
    if (criticalMiss) {
      pushMoment(criticalMiss, criticalMiss.quality, `Better was ${criticalMiss.bestMoveSan}`);
    }

    const pivot =
      analysisData.find((m) => m.ply >= 6 && m.ply <= 10 && !usedPlys.has(m.ply)) ??
      analysisData[Math.min(4, analysisData.length - 1)];
    if (pivot) {
      pushMoment(pivot, 'Opening Pivot', 'Early Battle Structure');
    }

    const last = analysisData[analysisData.length - 1];
    if (last) {
      pushMoment(last, 'Final Position', match.resultReason);
    }

    return moments.sort((a, b) => a.ply - b.ply);
  }, [analysisData, match.playerColor, match.resultReason]);

  return (
    <div className="flex flex-col h-full overflow-hidden bg-black/32">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 game-topbar shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-black text-zinc-200 hover:text-white min-h-[36px] px-2 -ml-2 rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <div className="text-center">
          <h2 className="font-display text-base font-black text-white">Post-Game Analysis</h2>
          <p className="text-[11px] font-extrabold text-zinc-300">
            vs {match.opponentName} · {match.accuracy}% Accuracy
          </p>
        </div>
        <div className="text-right font-mono-tabular text-xs font-black text-white min-w-[44px]">
          {formatEvalLabel(currentEval)}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3 space-y-3">
        <div className="w-full max-w-[380px] mx-auto">
          {visualMode === '3d' ? (
            <Board3D
              fen={currentFen}
              orientation={match.playerColor}
              pieceStyle={pieceStyle}
              luxuryFinish={luxuryFinish}
              cameraPreset={cameraPreset}
              interactive={false}
              lastMove={currentMove ? { from: currentMove.from, to: currentMove.to } : null}
              hint={hintForBoard}
              onMove={() => false}
            />
          ) : (
            <Board2D
              fen={currentFen}
              orientation={match.playerColor}
              pieceStyle={pieceStyle}
              luxuryFinish={luxuryFinish}
              showCoordinates={showCoordinates}
              interactive={false}
              lastMove={currentMove ? { from: currentMove.from, to: currentMove.to } : null}
              hint={hintForBoard}
              onMove={() => false}
            />
          )}
        </div>

        {/* Step Controls */}
        <div className="grid grid-cols-4 gap-2 max-w-[380px] mx-auto">
          <button
            type="button"
            onClick={() => setPlyIndex(0)}
            disabled={plyIndex === 0}
            aria-label="First move"
            className="h-10 rounded-xl obsidian-glass-card flex items-center justify-center text-white disabled:opacity-30 hover:bg-white hover:text-black transition-colors"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setPlyIndex((p) => Math.max(0, p - 1))}
            disabled={plyIndex === 0}
            aria-label="Previous move"
            className="h-10 rounded-xl obsidian-glass-card flex items-center justify-center text-white disabled:opacity-30 hover:bg-white hover:text-black transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setPlyIndex((p) => Math.min(analysisData.length, p + 1))}
            disabled={plyIndex === analysisData.length}
            aria-label="Next move"
            className="h-10 rounded-xl bg-white text-black flex items-center justify-center disabled:opacity-30 hover:bg-zinc-200 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setPlyIndex(analysisData.length)}
            disabled={plyIndex === analysisData.length}
            aria-label="Last move"
            className="h-10 rounded-xl obsidian-glass-card flex items-center justify-center text-white disabled:opacity-30 hover:bg-white hover:text-black transition-colors"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>

        {/* Move Coaching Insight */}
        <div className="luxury-card rounded-2xl p-3.5">
          {currentMove ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-white">
                  {currentMove.moveNumber}
                  {currentMove.color === 'w' ? '. ' : '... '}
                  {currentMove.san}
                </span>
                <span className="text-zinc-300 font-extrabold font-mono-tabular">
                  {currentMove.quality} · Eval {formatEvalLabel(currentMove.evalAfterCp)}
                </span>
              </div>
              <p className="text-xs font-extrabold text-zinc-200 leading-relaxed">{currentMove.comment}</p>
            </div>
          ) : (
            <p className="text-xs font-extrabold text-zinc-300">
              Starting position. Step forward to inspect move evaluations and engine suggestions.
            </p>
          )}
        </div>

        {/* Cinematic Match Reel */}
        {matchReel.length > 0 && (
          <div className="luxury-card rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Cinematic Match Reel</span>
              </span>
              <span className="text-[11px] font-extrabold text-zinc-300">Tap to jump</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {matchReel.map((moment) => {
                const active = plyIndex === moment.ply;
                return (
                  <button
                    key={moment.ply}
                    type="button"
                    onClick={() => setPlyIndex(moment.ply)}
                    className={`p-2.5 rounded-xl border text-left active:scale-[0.98] transition-transform transition-colors duration-150 ${
                      active
                        ? 'bg-white text-black border-white shadow-md'
                        : 'bg-black/55 text-white border-white/16 hover:border-white/40'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                      <span className={active ? 'text-zinc-700' : 'text-zinc-300'}>
                        {moment.tag}
                      </span>
                      <span className="font-mono-tabular">{moment.evalLabel}</span>
                    </div>
                    <p className="text-xs font-mono-tabular font-black mt-0.5 truncate">
                      {moment.moveLabel}
                    </p>
                    <p
                      className={`text-[10.5px] font-extrabold truncate mt-0.5 ${
                        active ? 'text-zinc-700' : 'text-zinc-300'
                      }`}
                    >
                      {moment.title}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Evaluation Graph */}
        {analysisData.length > 1 && (
          <div className="luxury-card rounded-2xl p-3">
            <div className="flex justify-between text-[11px] font-extrabold text-zinc-300 mb-1.5">
              <span>Evaluation Advantage</span>
              <span className="font-mono-tabular text-white">{analysisData.length} plies</span>
            </div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-14 bg-black/60 rounded-xl border border-white/14">
              <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
              <polygon points={chartPoints} fill="rgba(255,255,255,0.28)" />
              {plyIndex > 0 && (
                <line
                  x1={((plyIndex - 1) / Math.max(1, analysisData.length - 1)) * 100}
                  y1="0"
                  x2={((plyIndex - 1) / Math.max(1, analysisData.length - 1)) * 100}
                  y2="100"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
              )}
            </svg>
          </div>
        )}

        {/* Accuracy Breakdown */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="luxury-card rounded-2xl py-2.5 px-2">
            <p className="text-base font-mono-tabular font-black text-white">
              {summaryCounts.Best + summaryCounts.Great}
            </p>
            <p className="text-[11px] font-extrabold text-zinc-300">Best / Great</p>
          </div>
          <div className="luxury-card rounded-2xl py-2.5 px-2">
            <p className="text-base font-mono-tabular font-black text-white">
              {summaryCounts.Inaccuracy}
            </p>
            <p className="text-[11px] font-extrabold text-zinc-300">Inaccuracies</p>
          </div>
          <div className="luxury-card rounded-2xl py-2.5 px-2">
            <p className="text-base font-mono-tabular font-black text-white">
              {summaryCounts.Mistake + summaryCounts.Blunder}
            </p>
            <p className="text-[11px] font-extrabold text-zinc-300">Mistakes</p>
          </div>
        </div>

        {/* Move List Grid */}
        <div className="luxury-card rounded-2xl p-3.5">
          <p className="text-xs font-black uppercase tracking-[0.12em] text-zinc-300 mb-2">Move Log</p>
          <div className="grid grid-cols-2 gap-1.5">
            {analysisData.map((m) => {
              const active = plyIndex === m.ply;
              return (
                <button
                  key={m.ply}
                  type="button"
                  onClick={() => setPlyIndex(m.ply)}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs border active:scale-95 transition-transform transition-colors duration-150 ${
                    active
                      ? 'bg-white text-black border-white font-black'
                      : 'bg-black/55 text-white border-white/14 hover:border-white/40 font-extrabold'
                  }`}
                >
                  <span className="font-mono-tabular font-black">
                    {m.moveNumber}
                    {m.color === 'w' ? '.' : '...'} {m.san}
                  </span>
                  <span className={`text-[10px] font-extrabold ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                    {m.quality}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
