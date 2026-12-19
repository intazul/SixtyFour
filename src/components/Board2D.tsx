import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { AnimatePresence, motion } from 'motion/react';
import {
  BlindfoldStage,
  GoldenRouteStep,
  HintInfo,
  LuxuryFinishId,
  MoveStamp,
  PieceColor,
  PieceStyleId,
  PieceType,
  PremoveSpec,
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
  goldenRoute?: GoldenRouteStep[];
  highlightSquares?: string[];
  fogVisibleSquares?: Set<string> | null;
  blindfoldStage?: BlindfoldStage;
  bountySquare?: string | null;
  xrayData?: XRayAnalysis | null;
  kothHighlight?: boolean;
  allowEmptySquareTap?: boolean;
  allowPremove?: boolean;
  premove?: PremoveSpec | null;
  onSetPremove?: (pm: PremoveSpec | null) => void;
  moveStamp?: MoveStamp | null;
  shakeTrigger?: number;
  tensionMode?: 'none' | 'clock' | 'check' | 'brilliancy' | 'win';
  onMove: (from: string, to: string, promotion?: PieceType) => boolean;
  onSelectSquare?: (sq: string | null) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const EMPTY_HIGHLIGHTS: string[] = [];
const EMPTY_GOLDEN_ROUTE: GoldenRouteStep[] = [];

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
  isPremoveDrag: boolean;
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
  goldenRoute = EMPTY_GOLDEN_ROUTE,
  highlightSquares = EMPTY_HIGHLIGHTS,
  fogVisibleSquares = null,
  blindfoldStage = 'normal',
  bountySquare = null,
  xrayData = null,
  kothHighlight = false,
  allowEmptySquareTap = false,
  allowPremove = false,
  premove = null,
  onSetPremove,
  moveStamp = null,
  shakeTrigger = 0,
  tensionMode = 'none',
  onMove,
  onSelectSquare,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [premoveOrigin, setPremoveOrigin] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [hoverSquare, setHoverSquare] = useState<string | null>(null);
  const [userArrows, setUserArrows] = useState<{ from: string; to: string }[]>([]);
  const [userCircles, setUserCircles] = useState<string[]>([]);
  const annotationStartRef = useRef<string | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const dragLayerRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<{
    from: string;
    piece: { type: PieceType; color: PieceColor };
    isPremoveDrag: boolean;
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

  const isPremoveTurn = allowPremove && turn !== orientation;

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

  // Clear local selection & annotations cleanly when FEN changes
  useEffect(() => {
    setSelectedSquare(null);
    setPremoveOrigin(null);
    setActiveDrag(null);
    setHoverSquare(null);
    setUserArrows([]);
    setUserCircles([]);
    annotationStartRef.current = null;
    dragSessionRef.current = null;
  }, [fen]);

  // Keep shakeTrigger prop accepted for API compatibility without moving the board
  void shakeTrigger;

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
    // Right-click (or Shift+click) begins tactical gold annotation arrow / square mark
    if (e.pointerType === 'mouse' && (e.button === 2 || e.shiftKey)) {
      annotationStartRef.current = sqName;
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Clear manual annotations on normal left-click play
    if (userArrows.length > 0) setUserArrows([]);
    if (userCircles.length > 0) setUserCircles([]);

    if (allowEmptySquareTap) {
      setSelectedSquare(sqName);
      onSelectSquare?.(sqName);
      return;
    }

    // Premove queue interaction while waiting for opponent
    if (isPremoveTurn && !pendingPromotion) {
      if (premoveOrigin && premoveOrigin !== sqName) {
        onSetPremove?.({ from: premoveOrigin, to: sqName });
        setPremoveOrigin(null);
        return;
      }
      if (piece && piece.color === orientation) {
        const rect = gridRef.current?.getBoundingClientRect();
        const wasSelected = premoveOrigin === sqName;
        setPremoveOrigin(wasSelected ? null : sqName);
        if (rect) {
          dragSessionRef.current = {
            from: sqName,
            piece,
            isPremoveDrag: true,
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
      if (premove) {
        onSetPremove?.(null);
      }
      setPremoveOrigin(null);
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
          isPremoveDrag: false,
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
          isPremoveDrag: session.isPremoveDrag,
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
        if (session.isPremoveDrag) {
          if (dropSq && dropSq !== session.from) {
            onSetPremove?.({ from: session.from, to: dropSq });
          }
          setPremoveOrigin(null);
        } else if (dropSq && dropSq !== session.from && legalTargets.has(dropSq)) {
          attemptMove(session.from, dropSq, true);
        }
      } else if (session.wasAlreadySelected) {
        if (session.isPremoveDrag) {
          setPremoveOrigin(null);
        } else {
          setSelectedSquare(null);
          onSelectSquare?.(null);
        }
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
  }, [attemptMove, getSquareFromPoint, legalTargets, onSelectSquare, onSetPremove]);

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

  const goldenRouteCoords = useMemo(() => {
    if (!goldenRoute || goldenRoute.length === 0) return [];
    return goldenRoute.map((step) => {
      const from = sqToCoords(step.from, orientation);
      const to = sqToCoords(step.to, orientation);
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      // Pull endpoints slightly inward so the dotted path terminates neatly at the golden beacon
      const startPad = 2.6;
      const endPad = step.isPrimary ? 3.2 : 2.6;
      const sx = from.x + (dx / dist) * startPad;
      const sy = from.y + (dy / dist) * startPad;
      const ex = to.x - (dx / dist) * endPad;
      const ey = to.y - (dy / dist) * endPad;
      return {
        ...step,
        from,
        to,
        sx,
        sy,
        ex,
        ey,
      };
    });
  }, [goldenRoute, orientation]);

  const primaryGoldenStep = goldenRoute.find((s) => s.isPrimary) ?? null;

  const squareStyles = useMemo(() => {
    const styles: React.CSSProperties[][] = [];
    for (let r = 0; r < 8; r++) {
      const row: React.CSSProperties[] = [];
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const seedAngle = 116 + ((r * 17 + c * 31) % 34);
        const crossAngle = 36 + ((r * 23 + c * 11) % 28);
        const spotX = 20 + ((r * 29 + c * 19) % 58);
        const spotY = 18 + ((r * 13 + c * 37) % 60);

        if (isLight) {
          row.push({
            backgroundColor: finishSpec.boardLightHex[0],
            backgroundImage: [
              `radial-gradient(ellipse at ${spotX}% ${spotY}%, rgba(255,255,255,0.48) 0%, transparent 66%)`,
              `linear-gradient(${seedAngle}deg, transparent 22%, ${finishSpec.lightVeinRgba} 24.5%, transparent 28%)`,
              `linear-gradient(${crossAngle}deg, transparent 58%, ${finishSpec.lightVeinRgba} 60.5%, transparent 63.5%)`,
              `linear-gradient(175deg, ${finishSpec.boardLightHex[0]} 0%, ${finishSpec.boardLightHex[1]} 100%)`,
            ].join(', '),
          });
        } else {
          row.push({
            backgroundColor: finishSpec.boardDarkHex[1],
            backgroundImage: [
              `radial-gradient(ellipse at ${spotX}% ${spotY}%, rgba(255,255,255,0.065) 0%, transparent 60%)`,
              `linear-gradient(${seedAngle}deg, transparent 29%, ${finishSpec.darkVeinRgba} 32%, transparent 35.5%)`,
              `linear-gradient(${crossAngle}deg, transparent 62%, ${finishSpec.darkVeinRgba} 64.5%, transparent 67.5%)`,
              `linear-gradient(175deg, ${finishSpec.boardDarkHex[0]} 0%, ${finishSpec.boardDarkHex[1]} 100%)`,
            ].join(', '),
          });
        }
      }
      styles.push(row);
    }
    return styles;
  }, [finishSpec]);

  const silkTrailCoords = useMemo(() => {
    if (!lastMove) return null;
    const from = sqToCoords(lastMove.from, orientation);
    const to = sqToCoords(lastMove.to, orientation);
    if (from.x === to.x && from.y === to.y) return null;
    return { from, to };
  }, [lastMove, orientation]);

  const userArrowCoords = useMemo(() => {
    return userArrows.map((a) => ({
      ...a,
      fromPt: sqToCoords(a.from, orientation),
      toPt: sqToCoords(a.to, orientation),
    }));
  }, [userArrows, orientation]);

  const handleSquarePointerUp = (e: React.PointerEvent<HTMLButtonElement>, sqName: string) => {
    if (!annotationStartRef.current) return;
    const startSq = annotationStartRef.current;
    annotationStartRef.current = null;
    if (e.pointerType === 'mouse' && (e.button === 2 || e.shiftKey)) {
      if (startSq === sqName) {
        setUserCircles((prev) =>
          prev.includes(sqName) ? prev.filter((s) => s !== sqName) : [...prev, sqName]
        );
      } else {
        setUserArrows((prev) => {
          const exists = prev.some((a) => a.from === startSq && a.to === sqName);
          if (exists) return prev.filter((a) => !(a.from === startSq && a.to === sqName));
          return [...prev, { from: startSq, to: sqName }];
        });
      }
    }
  };

  return (
    <div
      style={{ background: finishSpec.frameGradient, contain: 'layout style' }}
      className="relative w-full aspect-square p-[8px] rounded-[20px] marble-frame select-none touch-none overscroll-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Ambient Tension / Check / Spotlight Edge Glow (zero layout shift) */}
      {tensionMode !== 'none' && (
        <div
          aria-hidden="true"
          className={`absolute -inset-[2px] rounded-[22px] pointer-events-none ${
            tensionMode === 'clock' || tensionMode === 'check' ? 'tension-edge-pulse' : ''
          }`}
          style={{
            boxShadow:
              tensionMode === 'clock'
                ? '0 0 26px 3px rgba(245, 158, 11, 0.5), inset 0 0 18px rgba(245, 158, 11, 0.35)'
                : tensionMode === 'check'
                  ? '0 0 24px 2px rgba(239, 68, 68, 0.45), inset 0 0 14px rgba(239, 68, 68, 0.25)'
                  : tensionMode === 'win' || tensionMode === 'brilliancy'
                    ? '0 0 34px 4px rgba(234, 213, 168, 0.55)'
                    : undefined,
          }}
        />
      )}
      {/* Recessed Museum Plinth Playing Field */}
      <div
        style={{
          boxShadow: `inset 0 0 0 1px ${finishSpec.inlayAccentRgba}, inset 0 2px 12px rgba(0,0,0,0.55)`,
        }}
        className="relative w-full h-full rounded-[12px] overflow-hidden bg-black/90"
      >
        <div
          ref={gridRef}
          className="grid grid-cols-[repeat(8,minmax(0,1fr))] grid-rows-[repeat(8,minmax(0,1fr))] w-full h-full"
        >
          {orderedRows.map((r, visualRowIdx) =>
            orderedCols.map((c, visualColIdx) => {
              const sqName = `${FILES[c]}${RANKS[r]}`;
              const isLight = (r + c) % 2 === 0;
              const piece = board[r][c];
              const isBeingDragged = activeDrag?.from === sqName;
              const isSelected = selectedSquare === sqName || premoveOrigin === sqName;
              const isPremoveSq = premove?.from === sqName || premove?.to === sqName;
              const isLastFrom = lastMove?.from === sqName;
              const isLastTo = lastMove?.to === sqName;
              const legalInfo = legalTargets.get(sqName);
              const isLegal = Boolean(legalInfo);
              const isCaptureTarget = Boolean(legalInfo?.isCapture);
              const isDragHover = Boolean(
                activeDrag &&
                  hoverSquare === sqName &&
                  (activeDrag.isPremoveDrag ? sqName !== activeDrag.from : isLegal)
              );
              const isHintSquare = hint?.from === sqName || hint?.to === sqName;
              const isGoldenOrigin = primaryGoldenStep?.from === sqName;
              const isGoldenTarget = primaryGoldenStep?.to === sqName;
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
              const stampForSq = !isFogged && moveStamp && moveStamp.square === sqName ? moveStamp : null;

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
                  onPointerUp={(e) => handleSquarePointerUp(e, sqName)}
                  onKeyDown={(e) => handleSquareKeyDown(e, sqName, piece?.color)}
                  aria-label={`Square ${sqName}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
                  style={squareStyles[r][c]}
                  className={`relative w-full h-full min-w-0 min-h-0 flex items-center justify-center touch-none focus:outline-none focus-visible:ring-1 focus-visible:ring-[#D8B979] ${
                    isLight
                      ? 'shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                      : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                  }`}
                >
                  {/* Last Move Champagne-Amber Translucent Highlight */}
                  {(isLastFrom || isLastTo) && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: isLight
                          ? 'rgba(202, 162, 88, 0.28)'
                          : 'rgba(214, 174, 98, 0.24)',
                      }}
                    />
                  )}

                  {/* Armed Premove Royal Plum Wash */}
                  {isPremoveSq && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: isLight
                          ? 'rgba(139, 92, 246, 0.30)'
                          : 'rgba(167, 139, 250, 0.28)',
                        boxShadow: 'inset 0 0 0 1.5px rgba(196, 181, 253, 0.65)',
                      }}
                    />
                  )}

                  {/* Selected Square or Active Drag Hover Illumination */}
                  {(isSelected || isDragHover) && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: isLight
                          ? 'rgba(202, 162, 88, 0.36)'
                          : 'rgba(218, 178, 102, 0.30)',
                        boxShadow: 'inset 0 0 0 2px rgba(218, 180, 106, 0.85)',
                      }}
                    />
                  )}

                  {/* Hint / Lesson Square Illumination */}
                  {(isHintSquare || isCustomHighlight) && (
                    <div
                      className="absolute inset-[2px] rounded-[4px] pointer-events-none"
                      style={{
                        border: '2px solid rgba(224, 188, 114, 0.92)',
                        background: isLight ? 'rgba(208, 168, 92, 0.16)' : 'rgba(224, 188, 114, 0.14)',
                      }}
                    />
                  )}

                  {/* Opening Guide Golden Origin & Target Glow */}
                  {isGoldenOrigin && (
                    <div
                      className="absolute inset-[3px] rounded-[5px] pointer-events-none"
                      style={{
                        border: '1.5px dashed rgba(242, 208, 125, 0.9)',
                        background: isLight ? 'rgba(230, 188, 96, 0.18)' : 'rgba(242, 208, 125, 0.16)',
                      }}
                    />
                  )}
                  {isGoldenTarget && (
                    <div
                      className="absolute inset-[3px] rounded-[5px] pointer-events-none"
                      style={{
                        border: '1.5px dashed rgba(247, 224, 158, 0.96)',
                        background: isLight
                          ? 'radial-gradient(circle, rgba(235, 192, 92, 0.34) 0%, rgba(235, 192, 92, 0.08) 78%)'
                          : 'radial-gradient(circle, rgba(245, 210, 126, 0.32) 0%, rgba(245, 210, 126, 0.08) 78%)',
                        boxShadow: 'inset 0 0 10px rgba(242, 208, 125, 0.32)',
                      }}
                    />
                  )}

                  {/* King in Check Crimson-Ruby Radial Aura */}
                  {isKingInCheck && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(220,38,38,0.72) 0%, rgba(185,28,28,0.34) 55%, transparent 80%)',
                      }}
                    />
                  )}

                  {/* Subtle Engraved Coordinate Labels */}
                  {showRankLabel && (
                    <span
                      className={`absolute top-[2px] left-[3.5px] text-[9px] font-mono-tabular font-bold leading-none pointer-events-none ${
                        isLight ? 'text-[#5C5447]/80' : 'text-[#C8C2B4]/75'
                      }`}
                    >
                      {RANKS[r]}
                    </span>
                  )}
                  {showFileLabel && (
                    <span
                      className={`absolute bottom-[2px] right-[3.5px] text-[9px] font-mono-tabular font-bold leading-none pointer-events-none ${
                        isLight ? 'text-[#5C5447]/80' : 'text-[#C8C2B4]/75'
                      }`}
                    >
                      {FILES[c]}
                    </span>
                  )}

                  {/* Capture Shockwave & Ghost Piece Fade */}
                  {isLastTo && lastMove?.captured && lastMove.capturedColor && (
                    <>
                      <div
                        className="absolute inset-2 rounded-full border-2 animate-capture-burst pointer-events-none"
                        style={{ borderColor: 'rgba(218, 182, 112, 0.85)' }}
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
                      className="absolute inset-[3px] border border-dashed rounded-[4px] pointer-events-none"
                      style={{
                        borderColor: isLight ? 'rgba(130, 100, 48, 0.55)' : 'rgba(218, 182, 112, 0.55)',
                        background: isLight ? 'rgba(130, 100, 48, 0.06)' : 'rgba(218, 182, 112, 0.07)',
                      }}
                    />
                  )}

                  {/* X-Ray Threat & Tension Lens Markers */}
                  {isHangingOwn && (
                    <>
                      <div
                        className="absolute inset-[5%] rounded-full border-2 border-dashed pointer-events-none z-20"
                        style={{ borderColor: 'rgba(239, 68, 68, 0.9)' }}
                      />
                      <span className="absolute top-[2px] right-[3px] z-20 text-[9px] font-mono-tabular font-extrabold leading-none pointer-events-none text-red-500">
                        !
                      </span>
                    </>
                  )}
                  {isHangingEnemy && (
                    <div
                      className="absolute inset-[6%] rounded-[5px] border-[1.75px] pointer-events-none z-20"
                      style={{ borderColor: 'rgba(218, 182, 112, 0.9)' }}
                    />
                  )}
                  {isContested && !isHangingOwn && !isHangingEnemy && (
                    <div
                      className={`absolute bottom-[3px] left-[3px] w-1.5 h-1.5 rounded-full pointer-events-none z-20 ${
                        isLight ? 'bg-zinc-700/75' : 'bg-zinc-300/80'
                      }`}
                    />
                  )}

                  {/* Bounty Target Crosshair Ring */}
                  {isBounty && (
                    <div
                      className="absolute inset-[5%] rounded-full border-[1.5px] border-dashed pointer-events-none z-20"
                      style={{ borderColor: 'rgba(218, 182, 112, 0.92)' }}
                    />
                  )}

                  {/* Active Piece — Animate ONLY the arriving piece with GPU spring; stationary pieces stay zero-overhead */}
                  {piece && !isFogged && blindfoldStage !== 'hidden' && (
                    isLastTo && moveDelta ? (
                      <motion.div
                        key={`glide-${sqName}-${piece.color}${piece.type}-${fen}`}
                        initial={{ x: `${moveDelta.dx}%`, y: `${moveDelta.dy}%`, scale: 1.05 }}
                        animate={{
                          x: '0%',
                          y: '0%',
                          scale: isSelected ? 1.07 : 1,
                          opacity: isBeingDragged ? 0.22 : 1,
                        }}
                        transition={{ type: 'spring', stiffness: 700, damping: 44, mass: 0.42 }}
                        className="relative z-10 w-[86%] h-[86%] pointer-events-none gpu-layer"
                      >
                        <ChessPiece2D
                          type={piece.type}
                          color={piece.color}
                          styleId={pieceStyle}
                          luxuryFinish={luxuryFinish}
                          blindfoldDots={blindfoldStage === 'dots'}
                        />
                      </motion.div>
                    ) : (
                      <div
                        className="relative z-10 w-[86%] h-[86%] pointer-events-none transition-transform duration-100 ease-out"
                        style={{
                          transform: isSelected ? 'scale(1.07) translateZ(0)' : 'scale(1) translateZ(0)',
                          opacity: isBeingDragged ? 0.22 : 1,
                        }}
                      >
                        <ChessPiece2D
                          type={piece.type}
                          color={piece.color}
                          styleId={pieceStyle}
                          luxuryFinish={luxuryFinish}
                          blindfoldDots={blindfoldStage === 'dots'}
                        />
                      </div>
                    )
                  )}

                  {/* Live Move Stamp Callout (!!, !, ?!, ?, ??) */}
                  {stampForSq && (
                    <motion.div
                      key={`stamp-${stampForSq.square}-${stampForSq.badge}-${fen}`}
                      initial={{ scale: 0.35, opacity: 0, y: 4 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                      className={`absolute top-[2px] right-[2px] z-30 min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[9.5px] font-mono-tabular font-black shadow-lg pointer-events-none ${
                        stampForSq.badge === '!!'
                          ? 'bg-[#E5C374] text-[#09090B]'
                          : stampForSq.badge === '!'
                            ? 'bg-emerald-400 text-[#09090B]'
                            : stampForSq.badge === '?!'
                              ? 'bg-amber-400 text-[#09090B]'
                              : stampForSq.badge === '?'
                                ? 'bg-orange-400 text-[#09090B]'
                                : 'bg-red-500 text-white'
                      }`}
                    >
                      {stampForSq.badge}
                    </motion.div>
                  )}

                  {/* Fog of War Shadow Veil */}
                  {isFogged && (
                    <div
                      className="absolute inset-0 z-25 pointer-events-none bg-[#050507]/88"
                      style={{
                        backgroundImage:
                          'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.03) 0%, rgba(0,0,0,0.92) 85%)',
                      }}
                    />
                  )}

                  {/* Dimensional Jewel Legal Move Indicator */}
                  {isLegal && !isCaptureTarget && (
                    <div
                      className="relative z-20 w-[25%] h-[25%] rounded-full pointer-events-none"
                      style={{
                        background: isLight
                          ? 'radial-gradient(circle at 35% 35%, rgba(64, 54, 40, 0.62), rgba(22, 18, 12, 0.45))'
                          : 'radial-gradient(circle at 35% 35%, rgba(238, 214, 162, 0.82), rgba(182, 148, 86, 0.55))',
                        boxShadow: isLight
                          ? '0 1px 2px rgba(255,255,255,0.3)'
                          : '0 0 8px rgba(218, 182, 112, 0.4)',
                      }}
                    />
                  )}
                  {isLegal && isCaptureTarget && (
                    <div
                      className="absolute inset-[7%] z-20 rounded-full border-[2.5px] pointer-events-none"
                      style={{
                        borderColor: isLight
                          ? 'rgba(138, 96, 36, 0.78)'
                          : 'rgba(224, 188, 116, 0.85)',
                        boxShadow: 'inset 0 0 6px rgba(0,0,0,0.22)',
                      }}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Continuous Subtle Studio Glaze & Corner Depth Vignette across the Marble Surface */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-20 rounded-[12px]"
          style={{
            background:
              tensionMode === 'clock'
                ? 'radial-gradient(circle at 50% 50%, transparent 48%, rgba(180,83,9,0.28) 100%)'
                : tensionMode === 'win' || tensionMode === 'brilliancy'
                  ? 'radial-gradient(circle at 50% 50%, rgba(247,232,190,0.16) 0%, transparent 62%)'
                  : 'linear-gradient(135deg, rgba(255,255,255,0.055) 0%, transparent 42%, rgba(0,0,0,0.14) 100%)',
          }}
        />

        {/* Signature Tapered Gold Silk Trail on Last Move */}
        {silkTrailCoords && (
          <svg
            key={`trail-${lastMove?.from}-${lastMove?.to}-${fen}`}
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none z-15 piece-silk-trail"
          >
            <line
              x1={silkTrailCoords.from.x}
              y1={silkTrailCoords.from.y}
              x2={silkTrailCoords.to.x}
              y2={silkTrailCoords.to.y}
              stroke="#F4D896"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray="16 6"
              opacity="0.58"
            />
          </svg>
        )}

        {/* User Tactical Annotation Circles & Arrows (Right-Click / Shift+Drag) */}
        {(userCircles.length > 0 || userArrowCoords.length > 0) && (
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none z-28"
          >
            <defs>
              <marker
                id="user-arrow-gold"
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.5"
                refY="2.1"
                orient="auto"
              >
                <polygon points="0 0, 4.2 2.1, 0 4.2" fill="#F2D07D" />
              </marker>
            </defs>
            {userCircles.map((sq) => {
              const pt = sqToCoords(sq, orientation);
              return (
                <circle
                  key={`uc-${sq}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="5.2"
                  fill="none"
                  stroke="#F2D07D"
                  strokeWidth="0.95"
                  opacity="0.92"
                />
              );
            })}
            {userArrowCoords.map((ar) => (
              <line
                key={`ua-${ar.from}-${ar.to}`}
                x1={ar.fromPt.x}
                y1={ar.fromPt.y}
                x2={ar.toPt.x}
                y2={ar.toPt.y}
                stroke="#F2D07D"
                strokeWidth="1.45"
                strokeLinecap="round"
                opacity="0.88"
                markerEnd="url(#user-arrow-gold)"
              />
            ))}
          </svg>
        )}

        {/* Floating GPU-Translated Dragged Piece */}
        {activeDrag && (
          <div
            ref={dragLayerRef}
            style={{
              width: `${activeDrag.squareSize * 0.98}px`,
              height: `${activeDrag.squareSize * 0.98}px`,
              marginLeft: `${-activeDrag.squareSize * 0.49}px`,
              marginTop: `${-activeDrag.squareSize * 0.57}px`,
              transform: `translate3d(${activeDrag.initialX}px, ${activeDrag.initialY}px, 0)`,
            }}
            className="absolute top-0 left-0 z-40 pointer-events-none gpu-layer drop-shadow-[0_14px_20px_rgba(0,0,0,0.72)] scale-110"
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

        {/* Opening Guide Golden Dotted Route Overlay */}
        {goldenRouteCoords.length > 0 && (
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none z-25"
          >
            <defs>
              <marker
                id="golden-route-arrow"
                markerWidth="4.4"
                markerHeight="4.4"
                refX="2.5"
                refY="2.2"
                orient="auto"
              >
                <polygon
                  points="0 0.2, 4.4 2.2, 0 4.2"
                  fill="#F6DC96"
                  stroke="#1B150A"
                  strokeWidth="0.35"
                />
              </marker>
              <filter id="golden-route-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="0.4" stdDeviation="0.9" floodColor="#F2C864" floodOpacity="0.72" />
              </filter>
            </defs>

            {/* Render future preview steps first, then active primary golden dotted path on top */}
            {goldenRouteCoords
              .slice()
              .sort((a, b) => Number(a.isPrimary) - Number(b.isPrimary))
              .map((step) => (
                <g key={`route-${step.stepNumber}-${step.from}-${step.to}`}>
                  {/* Subtle dark underlay for legibility on Carrara Ivory light squares */}
                  <line
                    x1={step.sx}
                    y1={step.sy}
                    x2={step.ex}
                    y2={step.ey}
                    stroke="#141009"
                    strokeWidth={step.isPrimary ? '2.55' : '1.45'}
                    strokeDasharray={step.isPrimary ? '2.2 1.8' : '1.4 2.0'}
                    strokeLinecap="round"
                    opacity={step.isPrimary ? '0.68' : '0.32'}
                  />
                  {/* Luminous Champagne-Gold Dotted Route */}
                  <line
                    x1={step.sx}
                    y1={step.sy}
                    x2={step.ex}
                    y2={step.ey}
                    stroke={step.isPrimary ? '#F6DC96' : '#DFC083'}
                    strokeWidth={step.isPrimary ? '1.45' : '0.9'}
                    strokeDasharray={step.isPrimary ? '2.2 1.8' : '1.4 2.0'}
                    strokeLinecap="round"
                    opacity={step.isPrimary ? '0.98' : '0.52'}
                    className={step.isPrimary ? 'golden-route-dash' : undefined}
                    filter={step.isPrimary ? 'url(#golden-route-glow)' : undefined}
                    markerEnd={step.isPrimary ? 'url(#golden-route-arrow)' : undefined}
                  />

                  {step.isPrimary ? (
                    <>
                      {/* Origin Gold Ring */}
                      <circle
                        cx={step.from.x}
                        cy={step.from.y}
                        r="2.1"
                        fill="none"
                        stroke="#F6DC96"
                        strokeWidth="0.75"
                        opacity="0.9"
                      />
                      {/* Destination Beacon Dot */}
                      <circle
                        cx={step.to.x}
                        cy={step.to.y}
                        r="2.4"
                        fill="#141009"
                        fillOpacity="0.65"
                        stroke="#F6DC96"
                        strokeWidth="0.8"
                      />
                      <circle cx={step.to.x} cy={step.to.y} r="1.05" fill="#FBE8B2" />
                    </>
                  ) : (
                    <>
                      {/* Future Planned Step Number Marker */}
                      <circle
                        cx={step.to.x}
                        cy={step.to.y}
                        r="2.3"
                        fill="#14110C"
                        fillOpacity="0.82"
                        stroke="#DFC083"
                        strokeWidth="0.55"
                        strokeDasharray="1.1 0.8"
                      />
                      <text
                        x={step.to.x}
                        y={step.to.y + 0.85}
                        textAnchor="middle"
                        fontSize="2.55"
                        fontWeight="800"
                        fill="#F3DBA0"
                      >
                        {step.stepNumber}
                      </text>
                    </>
                  )}
                </g>
              ))}
          </svg>
        )}

        {/* Computer Hint / Analysis Tapered Champagne-Gold Vector Arrow */}
        {hintCoords && (
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none z-30 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
          >
            <defs>
              <marker
                id="hint-arrowhead-gold"
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.4"
                refY="2.1"
                orient="auto"
              >
                <polygon
                  points="0 0, 4.2 2.1, 0 4.2"
                  fill="#E4C178"
                  stroke="#181410"
                  strokeWidth="0.35"
                />
              </marker>
            </defs>
            <line
              x1={hintCoords.from.x}
              y1={hintCoords.from.y}
              x2={hintCoords.to.x}
              y2={hintCoords.to.y}
              stroke="#14110D"
              strokeWidth="2.9"
              strokeLinecap="round"
              opacity="0.78"
            />
            <line
              x1={hintCoords.from.x}
              y1={hintCoords.from.y}
              x2={hintCoords.to.x}
              y2={hintCoords.to.y}
              stroke="#E4C178"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.96"
              markerEnd="url(#hint-arrowhead-gold)"
            />
          </svg>
        )}

        {/* Smooth Dark Obsidian Promotion Selector Overlay */}
        <AnimatePresence>
          {pendingPromotion && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="absolute inset-0 z-40 bg-black/68 backdrop-blur-[3px] flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="obsidian-glass-card rounded-2xl p-4 shadow-2xl w-full max-w-[264px]"
              >
                <p className="text-xs text-[#E5C98B] font-bold text-center mb-3 tracking-wide">
                  Promote Pawn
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
                      className="aspect-square rounded-xl bg-white/10 hover:bg-white/20 p-2 flex items-center justify-center transition-transform transition-colors duration-150 active:scale-95"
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
