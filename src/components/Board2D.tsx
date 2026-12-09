import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { AnimatePresence, motion } from 'motion/react';
import {
  BlindfoldStage,
  HintInfo,
  LuxuryFinishId,
  PieceColor,
  PieceStyleId,
  PieceType,
  XRayAnalysis,
} from '../types/chess';
import { ChessPiece2D } from './ChessPieces2D';
import { getFinishSpec } from '../data/skins';

interface Board2DProps {
  fen: string;
  orientation?: PieceColor;
  pieceStyle: PieceStyleId;
  luxuryFinish?: LuxuryFinishId;
  showCoordinates: boolean;
  interactive?: boolean;
  autoQueen?: boolean;
  lastMove?: { from: string; to: string; captured?: PieceType; capturedColor?: PieceColor } | null;
  hint?: HintInfo | null;
  highlightSquares?: string[];
  fogVisibleSquares?: Set<string> | null;
  blindfoldStage?: BlindfoldStage;
  bountySquare?: string | null;
  xrayData?: XRayAnalysis | null;
  kothHighlight?: boolean;
  allowEmptySquareTap?: boolean;
  onMove: (from: string, to: string, promotion?: PieceType) => boolean;
  onSelectSquare?: (sq: string | null) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const EMPTY_HIGHLIGHTS: string[] = [];

function sqToCoords(sq: string, orientation: PieceColor): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

interface ActiveDrag {
  from: string;
  piece: { type: PieceType; color: PieceColor };
  squareSize: number;
  initialX: number;
  initialY: number;
}

const Board2DInner: React.FC<Board2DProps> = ({
  fen,
  orientation = 'w',
  pieceStyle,
  luxuryFinish = 'obsidian',
  showCoordinates,
  interactive = true,
  autoQueen = false,
  lastMove = null,
  hint = null,
  highlightSquares = EMPTY_HIGHLIGHTS,
  fogVisibleSquares = null,
  blindfoldStage = 'normal',
  bountySquare = null,
  xrayData = null,
  kothHighlight = false,
  allowEmptySquareTap = false,
  onMove,
  onSelectSquare,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [hoverSquare, setHoverSquare] = useState<string | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const dragLayerRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<{
    from: string;
    piece: { type: PieceType; color: PieceColor };
    wasAlreadySelected: boolean;
    startX: number;
    startY: number;
    rect: DOMRect;
    isDragging: boolean;
    pointerId: number;
  } | null>(null);
  const skipGlideToRef = useRef<string | null>(null);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = useMemo(() => chess.board(), [chess]);
  const inCheck = chess.inCheck();
  const turn = chess.turn();
  const finishSpec = useMemo(() => getFinishSpec(luxuryFinish), [luxuryFinish]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return new Map<string, { isCapture: boolean; needsPromo: boolean }>();
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    const map = new Map<string, { isCapture: boolean; needsPromo: boolean }>();
    for (const m of moves) {
      const existing = map.get(m.to);
      map.set(m.to, {
        isCapture: Boolean(m.captured) || Boolean(existing?.isCapture),
        needsPromo: Boolean(m.promotion) || Boolean(existing?.needsPromo),
      });
    }
    return map;
  }, [chess, selectedSquare]);

  // Clear selection smoothly if turn or position resets externally
  useEffect(() => {
    setSelectedSquare(null);
    setActiveDrag(null);
    setHoverSquare(null);
    dragSessionRef.current = null;
  }, [fen]);

  const orderedRows = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const orderedCols = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  const getSquareFromPoint = useCallback(
    (clientX: number, clientY: number, rect: DOMRect): string | null => {
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
      const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
      const fileIdx = orientation === 'w' ? col : 7 - col;
      const rankIdx = orientation === 'w' ? row : 7 - row;
      return `${FILES[fileIdx]}${RANKS[rankIdx]}`;
    },
    [orientation]
  );

  const attemptMove = useCallback(
    (fromSq: string, toSq: string, viaDrag: boolean) => {
      const targetInfo = legalTargets.get(toSq);
      if (!targetInfo) return false;

      if (targetInfo.needsPromo && !autoQueen) {
        setPendingPromotion({ from: fromSq, to: toSq, color: turn });
        return true;
      }

      if (viaDrag) {
        skipGlideToRef.current = `${fromSq}-${toSq}`;
      } else {
        skipGlideToRef.current = null;
      }

      const moved = onMove(fromSq, toSq, targetInfo.needsPromo ? 'q' : undefined);
      if (moved) {
        setSelectedSquare(null);
        onSelectSquare?.(null);
      }
      return moved;
    },
    [autoQueen, legalTargets, onMove, onSelectSquare, turn]
  );

  const handleSquarePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    sqName: string,
    piece: { type: PieceType; color: PieceColor } | null
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    if (allowEmptySquareTap) {
      setSelectedSquare(sqName);
      onSelectSquare?.(sqName);
      return;
    }
    if (!interactive || pendingPromotion) return;

    // Instant tap-to-move if a piece is already selected and user taps a legal destination
    if (selectedSquare && legalTargets.has(sqName)) {
      attemptMove(selectedSquare, sqName, false);
      return;
    }

    if (piece && piece.color === turn) {
      const rect = gridRef.current?.getBoundingClientRect();
      const wasSelected = selectedSquare === sqName;
      if (!wasSelected) {
        setSelectedSquare(sqName);
        onSelectSquare?.(sqName);
      }
      if (rect) {
        dragSessionRef.current = {
          from: sqName,
          piece,
          wasAlreadySelected: wasSelected,
          startX: e.clientX,
          startY: e.clientY,
          rect,
          isDragging: false,
          pointerId: e.pointerId,
        };
      }
      return;
    }

    setSelectedSquare(null);
    onSelectSquare?.(null);
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      if (!session.isDragging && dx * dx + dy * dy > 36) {
        session.isDragging = true;
        setActiveDrag({
          from: session.from,
          piece: session.piece,
          squareSize: session.rect.width / 8,
          initialX: e.clientX - session.rect.left,
          initialY: e.clientY - session.rect.top,
        });
      }

      if (session.isDragging) {
        if (dragLayerRef.current) {
          const localX = e.clientX - session.rect.left;
          const localY = e.clientY - session.rect.top;
          dragLayerRef.current.style.transform = `translate3d(${localX}px, ${localY}px, 0)`;
        }
        const over = getSquareFromPoint(e.clientX, e.clientY, session.rect);
        setHoverSquare((prev) => (prev === over ? prev : over));
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;
      dragSessionRef.current = null;

      if (session.isDragging) {
        const dropSq = getSquareFromPoint(e.clientX, e.clientY, session.rect);
        setActiveDrag(null);
        setHoverSquare(null);
        if (dropSq && dropSq !== session.from && legalTargets.has(dropSq)) {
          attemptMove(session.from, dropSq, true);
        }
      } else if (session.wasAlreadySelected) {
        // Second tap on same piece toggles selection off cleanly
        setSelectedSquare(null);
        onSelectSquare?.(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [attemptMove, getSquareFromPoint, legalTargets, onSelectSquare]);

  const handleSquareKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    sqName: string,
    pieceColor?: PieceColor
  ) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (allowEmptySquareTap) {
      setSelectedSquare(sqName);
      onSelectSquare?.(sqName);
      return;
    }
    if (!interactive || pendingPromotion) return;
    if (selectedSquare && legalTargets.has(sqName)) {
      attemptMove(selectedSquare, sqName, false);
      return;
    }
    if (pieceColor === turn) {
      const next = selectedSquare === sqName ? null : sqName;
      setSelectedSquare(next);
      onSelectSquare?.(next);
    } else {
      setSelectedSquare(null);
      onSelectSquare?.(null);
    }
  };

  const moveDelta = useMemo(() => {
    if (!lastMove) return null;
    if (skipGlideToRef.current === `${lastMove.from}-${lastMove.to}`) {
      return null;
    }
    const fromF = FILES.indexOf(lastMove.from[0]);
    const fromR = RANKS.indexOf(lastMove.from[1]);
    const toF = FILES.indexOf(lastMove.to[0]);
    const toR = RANKS.indexOf(lastMove.to[1]);
    const dx = (orientation === 'w' ? fromF - toF : toF - fromF) * 100;
    const dy = (orientation === 'w' ? fromR - toR : toR - fromR) * 100;
    return { dx, dy };
  }, [lastMove, orientation]);

  const hintCoords = useMemo(() => {
    if (!hint) return null;
    return {
      from: sqToCoords(hint.from, orientation),
      to: sqToCoords(hint.to, orientation),
    };
  }, [hint, orientation]);

  const lightSquareStyle = useMemo(
    () => ({
      backgroundColor: finishSpec.boardLightHex[0],
      backgroundImage: `radial-gradient(ellipse at 72% 28%, rgba(255,255,255,0.85) 0%, transparent 65%), linear-gradient(132deg, transparent 22%, rgba(0,0,0,0.07) 24%, rgba(0,0,0,0.02) 25.5%, transparent 28%), linear-gradient(180deg, ${finishSpec.boardLightHex[0]} 0%, ${finishSpec.boardLightHex[1]} 100%)`,
    }),
    [finishSpec]
  );

  const darkSquareStyle = useMemo(
    () => ({
      backgroundColor: finishSpec.boardDarkHex[1],
      backgroundImage: `radial-gradient(ellipse at 24% 20%, rgba(255,255,255,0.12) 0%, transparent 56%), linear-gradient(127deg, transparent 31%, rgba(255,255,255,0.09) 34%, rgba(255,255,255,0.02) 36%, transparent 39%), linear-gradient(180deg, ${finishSpec.boardDarkHex[0]} 0%, ${finishSpec.boardDarkHex[1]} 100%)`,
    }),
    [finishSpec]
  );

  return (
    <div className="relative w-full aspect-square p-[7px] rounded-2xl marble-frame border border-white/20 select-none touch-none">
      {/* Inner Metallic Inlay Rim */}
      <div className="relative w-full h-full rounded-[10px] overflow-hidden ring-1 ring-white/35 shadow-[inset_0_0_12px_rgba(0,0,0,0.4)]">
        <div ref={gridRef} className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {orderedRows.map((r, visualRowIdx) =>
            orderedCols.map((c, visualColIdx) => {
              const sqName = `${FILES[c]}${RANKS[r]}`;
              const isLight = (r + c) % 2 === 0;
              const piece = board[r][c];
              const isBeingDragged = activeDrag?.from === sqName;
              const isSelected = selectedSquare === sqName;
              const isLastFrom = lastMove?.from === sqName;
              const isLastTo = lastMove?.to === sqName;
              const legalInfo = legalTargets.get(sqName);
              const isLegal = Boolean(legalInfo);
              const isCaptureTarget = Boolean(legalInfo?.isCapture);
              const isDragHover = Boolean(activeDrag && hoverSquare === sqName && isLegal);
              const isHintSquare = hint?.from === sqName || hint?.to === sqName;
              const isCustomHighlight = highlightSquares.includes(sqName);
              const isFogged = Boolean(fogVisibleSquares && !fogVisibleSquares.has(sqName));
              const isBounty = bountySquare === sqName && !isFogged;
              const isHillSquare =
                kothHighlight && (sqName === 'd4' || sqName === 'd5' || sqName === 'e4' || sqName === 'e5');
              const isHangingOwn = !isFogged && Boolean(xrayData?.hangingOwn.includes(sqName));
              const isHangingEnemy = !isFogged && Boolean(xrayData?.hangingEnemy.includes(sqName));
              const isContested = !isFogged && Boolean(xrayData?.contested.includes(sqName));
              const isKingInCheck =
                !isFogged && inCheck && piece?.type === 'k' && piece.color === turn;

              const showRankLabel = showCoordinates && visualColIdx === 0;
              const showFileLabel = showCoordinates && visualRowIdx === 7;

              return (
                <button
                  key={sqName}
                  type="button"
                  onPointerDown={(e) =>
                    handleSquarePointerDown(
                      e,
                      sqName,
                      piece ? { type: piece.type, color: piece.color } : null
                    )
                  }
                  onKeyDown={(e) => handleSquareKeyDown(e, sqName, piece?.color)}
                  aria-label={`Square ${sqName}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
                  style={isLight ? lightSquareStyle : darkSquareStyle}
                  className="relative w-full h-full flex items-center justify-center touch-none focus:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400"
                >
                  {/* Last Move Contrasting Monochrome Wash */}
                  {(isLastFrom || isLastTo) && (
                    <div
                      className={`absolute inset-0 pointer-events-none ${
                        isLight ? 'bg-black/[0.12]' : 'bg-white/[0.18]'
                      }`}
                    />
                  )}

                  {/* Selected Square or Active Drag Hover Rim */}
                  {(isSelected || isDragHover) && (
                    <div
                      className={`absolute inset-0 pointer-events-none ring-2 ring-inset ${
                        isLight ? 'bg-black/[0.14] ring-black/85' : 'bg-white/[0.20] ring-white/90'
                      }`}
                    />
                  )}

                  {/* Hint / Lesson Square Illumination */}
                  {(isHintSquare || isCustomHighlight) && (
                    <div
                      className={`absolute inset-[2px] border-2 rounded-[3px] pointer-events-none ${
                        isLight
                          ? 'border-black/80 bg-black/[0.08]'
                          : 'border-white/90 bg-white/[0.12]'
                      }`}
                    />
                  )}

                  {/* King in Check Radiant Monochrome Ring */}
                  {isKingInCheck && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: isLight
                          ? 'radial-gradient(circle, rgba(9,9,11,0.42) 0%, rgba(9,9,11,0.14) 58%, transparent 78%)'
                          : 'radial-gradient(circle, rgba(255,255,255,0.58) 0%, rgba(255,255,255,0.18) 58%, transparent 78%)',
                      }}
                    />
                  )}

                  {/* Bold Coordinate Labels */}
                  {showRankLabel && (
                    <span
                      className={`absolute top-[2px] left-[3px] text-[9.5px] font-mono-tabular font-bold leading-none pointer-events-none ${
                        isLight ? 'text-zinc-600' : 'text-zinc-300'
                      }`}
                    >
                      {RANKS[r]}
                    </span>
                  )}
                  {showFileLabel && (
                    <span
                      className={`absolute bottom-[2px] right-[3px] text-[9.5px] font-mono-tabular font-bold leading-none pointer-events-none ${
                        isLight ? 'text-zinc-600' : 'text-zinc-300'
                      }`}
                    >
                      {FILES[c]}
                    </span>
                  )}

                  {/* Capture Shockwave & Ghost Piece Fade */}
                  {isLastTo && lastMove?.captured && lastMove.capturedColor && (
                    <>
                      <div
                        className={`absolute inset-2 rounded-full border-2 animate-capture-burst pointer-events-none ${
                          isLight ? 'border-black/60' : 'border-white/75'
                        }`}
                      />
                      <motion.div
                        key={`cap-${lastMove.from}-${lastMove.to}-${fen}`}
                        initial={{ scale: 0.9, opacity: 0.85, rotate: 0 }}
                        animate={{ scale: 0.2, opacity: 0, rotate: 24 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-[10%] pointer-events-none gpu-layer"
                      >
                        <ChessPiece2D
                          type={lastMove.captured}
                          color={lastMove.capturedColor}
                          styleId={pieceStyle}
                          luxuryFinish={luxuryFinish}
                        />
                      </motion.div>
                    </>
                  )}

                  {/* King of the Hill Center Summit Marker */}
                  {isHillSquare && (
                    <div
                      className={`absolute inset-[3px] border border-dashed rounded-[4px] pointer-events-none ${
                        isLight ? 'border-black/45 bg-black/[0.04]' : 'border-white/55 bg-white/[0.06]'
                      }`}
                    />
                  )}

                  {/* X-Ray Threat & Tension Lens Markers */}
                  {isHangingOwn && (
                    <>
                      <div
                        className={`absolute inset-[4%] rounded-full border-2 border-dashed pointer-events-none z-20 ${
                          isLight ? 'border-black' : 'border-white'
                        }`}
                      />
                      <span
                        className={`absolute top-[2px] right-[3px] z-20 text-[9px] font-mono-tabular font-extrabold leading-none pointer-events-none ${
                          isLight ? 'text-black' : 'text-white'
                        }`}
                      >
                        !
                      </span>
                    </>
                  )}
                  {isHangingEnemy && (
                    <div
                      className={`absolute inset-[6%] rounded-[5px] border-[1.75px] pointer-events-none z-20 ${
                        isLight ? 'border-black/85' : 'border-white/90'
                      }`}
                    />
                  )}
                  {isContested && !isHangingOwn && !isHangingEnemy && (
                    <div
                      className={`absolute bottom-[3px] left-[3px] w-1.5 h-1.5 rounded-full pointer-events-none z-20 ${
                        isLight ? 'bg-black/75' : 'bg-white/85'
                      }`}
                    />
                  )}

                  {/* Bounty Target Crosshair Ring */}
                  {isBounty && (
                    <div
                      className={`absolute inset-[5%] rounded-full border-[1.5px] border-dashed pointer-events-none z-20 ${
                        isLight ? 'border-black' : 'border-white'
                      }`}
                    />
                  )}

                  {/* Active Piece with Persistent Key & Smooth Glide Arrival */}
                  {piece && !isFogged && blindfoldStage !== 'hidden' && (
                    <motion.div
                      key={`${sqName}-${piece.color}${piece.type}`}
                      initial={
                        isLastTo && moveDelta
                          ? { x: `${moveDelta.dx}%`, y: `${moveDelta.dy}%`, scale: 1.07 }
                          : false
                      }
                      animate={{
                        x: '0%',
                        y: '0%',
                        scale: isSelected ? 1.08 : 1,
                        opacity: isBeingDragged ? 0.22 : 1,
                      }}
                      transition={{ type: 'spring', stiffness: 600, damping: 36, mass: 0.5 }}
                      className="relative z-10 w-[84%] h-[84%] pointer-events-none gpu-layer"
                    >
                      <ChessPiece2D
                        type={piece.type}
                        color={piece.color}
                        styleId={pieceStyle}
                        luxuryFinish={luxuryFinish}
                        blindfoldDots={blindfoldStage === 'dots'}
                      />
                    </motion.div>
                  )}

                  {/* Fog of War Shadow Veil */}
                  {isFogged && (
                    <div
                      className="absolute inset-0 z-25 pointer-events-none bg-[#050507]/86"
                      style={{
                        backgroundImage:
                          'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.03) 0%, rgba(0,0,0,0.92) 85%)',
                      }}
                    />
                  )}

                  {/* Legal Move Indicator */}
                  {isLegal && !isCaptureTarget && (
                    <div
                      className={`relative z-20 w-[26%] h-[26%] rounded-full pointer-events-none ${
                        isLight
                          ? 'bg-black/35 ring-1 ring-white/60'
                          : 'bg-white/65 shadow-[0_0_8px_rgba(255,255,255,0.45)]'
                      }`}
                    />
                  )}
                  {isLegal && isCaptureTarget && (
                    <div
                      className={`absolute inset-[7%] z-20 rounded-full border-[2.5px] pointer-events-none ${
                        isLight
                          ? 'border-black/70'
                          : 'border-white/85 shadow-[0_0_10px_rgba(255,255,255,0.35)]'
                      }`}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Floating GPU-Translated Dragged Piece */}
        {activeDrag && (
          <div
            ref={dragLayerRef}
            style={{
              width: `${activeDrag.squareSize * 0.96}px`,
              height: `${activeDrag.squareSize * 0.96}px`,
              marginLeft: `${-activeDrag.squareSize * 0.48}px`,
              marginTop: `${-activeDrag.squareSize * 0.56}px`,
              transform: `translate3d(${activeDrag.initialX}px, ${activeDrag.initialY}px, 0)`,
            }}
            className="absolute top-0 left-0 z-40 pointer-events-none gpu-layer drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)] scale-110"
          >
            <ChessPiece2D
              type={activeDrag.piece.type}
              color={activeDrag.piece.color}
              styleId={pieceStyle}
              luxuryFinish={luxuryFinish}
              blindfoldDots={blindfoldStage === 'dots'}
            />
          </div>
        )}

        {/* Computer Hint / Analysis Vector Arrow */}
        {hintCoords && (
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none z-30"
          >
            <defs>
              <marker
                id="hint-arrowhead-light"
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="#18181B" stroke="#FFFFFF" strokeWidth="0.4" />
              </marker>
            </defs>
            <line
              x1={hintCoords.from.x}
              y1={hintCoords.from.y}
              x2={hintCoords.to.x}
              y2={hintCoords.to.y}
              stroke="#FFFFFF"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.7"
            />
            <line
              x1={hintCoords.from.x}
              y1={hintCoords.from.y}
              x2={hintCoords.to.x}
              y2={hintCoords.to.y}
              stroke="#18181B"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.95"
              markerEnd="url(#hint-arrowhead-light)"
            />
          </svg>
        )}

        {/* Smooth Promotion Selector Overlay */}
        <AnimatePresence>
          {pendingPromotion && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="absolute inset-0 z-40 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="bg-white border border-black/15 rounded-2xl p-4 shadow-2xl w-full max-w-[260px]"
              >
                <p className="text-xs text-zinc-700 font-extrabold text-center mb-3 tracking-wide">
                  Select Promotion Piece
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {(['q', 'r', 'b', 'n'] as PieceType[]).map((pType) => (
                    <button
                      key={pType}
                      type="button"
                      onClick={() => {
                        onMove(pendingPromotion.from, pendingPromotion.to, pType);
                        setPendingPromotion(null);
                        setSelectedSquare(null);
                        onSelectSquare?.(null);
                      }}
                      className="aspect-square rounded-xl bg-[#F4F4F6] hover:bg-zinc-200 border border-black/10 p-2 flex items-center justify-center transition-transform transition-colors duration-150 active:scale-95"
                    >
                      <ChessPiece2D
                        type={pType}
                        color={pendingPromotion.color}
                        styleId={pieceStyle}
                        luxuryFinish={luxuryFinish}
                      />
                    </button>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export const Board2D = React.memo(Board2DInner);
